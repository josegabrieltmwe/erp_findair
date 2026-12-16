<?php

declare(strict_types=1);

namespace Findair\Bff\Auth;

use Findair\Bff\Proxy\UpstreamUrl;
use GuzzleHttp\ClientInterface;

/**
 * Suplantación de USUARIO (solo personal TMWE): habla con la acción api_user_impersonate del backend.
 * El backend decide y audita (anagrafica real 1, scope user:impersonate, destino elegible); aquí solo se transporta.
 * Distinta de PartnerSwitcher: esa suplanta un partner con una cabecera; esta cambia de identidad con otro token.
 */
final class UserImpersonator
{
    private const ACTION = 'api_user_impersonate';
    /** Entrada a FindAir con un ticket de un solo uso (plan §9 de la suplantación). */
    private const TICKET_ACTION = 'api_user_impersonate_ticket';

    public function __construct(
        private readonly ClientInterface $http,
        private readonly UpstreamUrl $urls,
    ) {
    }

    /** @return array{status: int, data: array<string, mixed>, code: ?string} */
    public function eligible(string $accessToken, int $anagraficaId, string $q, string $requestId): array
    {
        return $this->call('GET', $accessToken, $requestId, ['anagrafica_id' => (string) $anagraficaId, 'q' => mb_substr($q, 0, 100)]);
    }

    /**
     * Anagrafiche clientes de un partner (para el segundo autocomplete del modo FindAir).
     *
     * @return array{status: int, data: array<string, mixed>, code: ?string}
     */
    public function customers(string $accessToken, int $partnerId, string $q, string $requestId): array
    {
        return $this->call('GET', $accessToken, $requestId, ['customers_of' => (string) $partnerId, 'q' => mb_substr($q, 0, 100)]);
    }

    /** @return array{status: int, data: array<string, mixed>, code: ?string} */
    public function start(string $accessToken, int $userId, string $reason, string $requestId): array
    {
        return $this->call('POST', $accessToken, $requestId, [], ['user_id' => $userId, 'reason' => $reason]);
    }

    /**
     * Clients de FindAir a los que se puede entrar como el usuario.
     *
     * @return array{status: int, data: array<string, mixed>, code: ?string}
     */
    public function findairClients(string $accessToken, int $userId, string $requestId): array
    {
        return $this->call('GET', $accessToken, $requestId, ['user_id' => (string) $userId], null, self::TICKET_ACTION);
    }

    /**
     * Pide un ticket de un solo uso (60 s) para entrar a FindAir como el usuario. El ticket NO es un token y no se guarda.
     *
     * @return array{status: int, data: array<string, mixed>, code: ?string}
     */
    public function findairTicket(string $accessToken, int $userId, int $clientId, string $reason, string $requestId): array
    {
        return $this->call('POST', $accessToken, $requestId, [], ['user_id' => $userId, 'client_id' => $clientId, 'reason' => $reason], self::TICKET_ACTION);
    }

    /** Termina la sesión de suplantación del token (el del suplantado, o el del administrador con su session_id). */
    /** @return array{status: int, data: array<string, mixed>, code: ?string} */
    public function end(string $accessToken, string $requestId, ?int $sessionId = null): array
    {
        return $this->call('DELETE', $accessToken, $requestId, $sessionId !== null ? ['session_id' => (string) $sessionId] : []);
    }

    /**
     * @param array<string, string> $query
     * @param array<string, mixed>|null $json
     * @return array{status: int, data: array<string, mixed>, code: ?string}
     */
    private function call(string $method, string $accessToken, string $requestId, array $query = [], ?array $json = null, string $action = self::ACTION): array
    {
        $options = [
            'headers' => ['Authorization' => 'Bearer ' . $accessToken, 'Accept' => 'application/json', 'X-Request-Id' => $requestId],
            'http_errors' => false,
            'allow_redirects' => false,
            'timeout' => 10,
        ];
        if ($json !== null) {
            $options['json'] = $json;
        }
        try {
            $response = $this->http->request($method, $this->urls->internal($action, $query), $options);
        } catch (\Throwable) {
            return ['status' => 502, 'data' => [], 'code' => 'upstream_error'];
        }
        $decoded = json_decode((string) $response->getBody(), true);
        $decoded = is_array($decoded) ? $decoded : [];
        $data = is_array($decoded['data'] ?? null) ? $decoded['data'] : [];
        $code = is_array($decoded['error'] ?? null) && is_string($decoded['error']['code'] ?? null) ? $decoded['error']['code'] : null;

        return ['status' => $response->getStatusCode(), 'data' => $data, 'code' => $code];
    }
}
