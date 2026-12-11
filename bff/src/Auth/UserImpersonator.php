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

    /** @return array{status: int, data: array<string, mixed>, code: ?string} */
    public function start(string $accessToken, int $userId, string $reason, string $requestId): array
    {
        return $this->call('POST', $accessToken, $requestId, [], ['user_id' => $userId, 'reason' => $reason]);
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
    private function call(string $method, string $accessToken, string $requestId, array $query = [], ?array $json = null): array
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
            $response = $this->http->request($method, $this->urls->internal(self::ACTION, $query), $options);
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
