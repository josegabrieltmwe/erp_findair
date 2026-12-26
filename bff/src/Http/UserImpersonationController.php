<?php

declare(strict_types=1);

namespace Findair\Bff\Http;

use Findair\Bff\Auth\OAuthClient;
use Findair\Bff\Auth\TokenSet;
use Findair\Bff\Auth\TokenVault;
use Findair\Bff\Auth\UserContextProvider;
use Findair\Bff\Auth\UserImpersonationState;
use Findair\Bff\Auth\UserImpersonator;
use Findair\Bff\Session\Session;
use Findair\Bff\Support\ProblemDetails;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Log\LoggerInterface;

/**
 * Suplantación de USUARIO por el personal TMWE: entrar al ERP como un usuario concreto y volver al administrador real.
 * Plan: api/docs/03-diseno/suplantacion_usuario/PLAN.md. El backend autoriza y audita; el BFF cambia los tokens de la sesión.
 */
final class UserImpersonationController
{
    public function __construct(
        private readonly UserImpersonator $impersonator,
        private readonly UserContextProvider $context,
        private readonly TokenVault $vault,
        private readonly OAuthClient $oauth,
        private readonly CsrfGuard $csrf,
        private readonly LoggerInterface $logger,
    ) {
    }

    /** Usuarios de una anagrafica con su elegibilidad. Solo el administrador real, no durante una suplantación. */
    public function eligible(Request $request, ResponseInterface $response): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $this->session($request);
        if ($denied = $this->gate($session, $requestId)) {
            return $denied;
        }
        $query = $request->getQueryParams();
        $anagrafica = $query['anagrafica_id'] ?? null;
        // Desde 1: el personal de TMWE (anagrafica 1) también se puede suplantar.
        if (!is_string($anagrafica) || !ctype_digit($anagrafica) || (int) $anagrafica < 1) {
            return ProblemDetails::response(422, 'invalid_partner', 'Partner no válido', 'anagrafica_id debe ser un entero positivo.', $requestId);
        }
        $q = is_string($query['q'] ?? null) ? $query['q'] : '';

        $result = $this->impersonator->eligible($this->tokens($request)->accessToken, (int) $anagrafica, $q, $requestId);
        if ($result['status'] !== 200) {
            return $this->upstreamFailure($result, $requestId);
        }

        return $this->json($response, ['users' => is_array($result['data']['users'] ?? null) ? $result['data']['users'] : []]);
    }

    /** Clientes (anagrafiche) de un partner, con su número de usuarios. Misma puerta que eligible(): solo el administrador real. */
    public function customers(Request $request, ResponseInterface $response): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $this->session($request);
        if ($denied = $this->gate($session, $requestId)) {
            return $denied;
        }
        $query = $request->getQueryParams();
        $partner = $query['partner_id'] ?? null;
        // El 1 (TMWE) también vale: sus clientes directos (p. ej. los autoregistrados de findair.it) se pueden suplantar.
        if (!is_string($partner) || !ctype_digit($partner) || (int) $partner < 1) {
            return ProblemDetails::response(422, 'invalid_partner', 'Partner no válido', 'partner_id debe ser un entero positivo.', $requestId);
        }
        $q = is_string($query['q'] ?? null) ? $query['q'] : '';

        $result = $this->impersonator->customers($this->tokens($request)->accessToken, (int) $partner, $q, $requestId);
        if ($result['status'] !== 200) {
            return $this->upstreamFailure($result, $requestId);
        }

        return $this->json($response, ['customers' => is_array($result['data']['customers'] ?? null) ? $result['data']['customers'] : []]);
    }

    /** Inicia la suplantación de {user_id, reason}. */
    public function start(Request $request, ResponseInterface $response): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $this->session($request);
        if (!$this->csrf->tokenIsValid($request, $session)) {
            return ProblemDetails::response(403, 'csrf_invalid', 'Token CSRF no válido', null, $requestId);
        }
        if ($denied = $this->gate($session, $requestId)) {
            return $denied;
        }

        $body = json_decode((string) $request->getBody(), true);
        $userId = is_array($body) ? ($body['user_id'] ?? null) : null;
        $reason = is_array($body) && is_string($body['reason'] ?? null) ? trim($body['reason']) : '';
        if (!(is_int($userId) || (is_string($userId) && ctype_digit($userId))) || (int) $userId <= 0) {
            return ProblemDetails::response(422, 'invalid_user', 'Usuario no válido', 'user_id debe ser un entero.', $requestId);
        }
        $length = mb_strlen($reason);
        if ($length < 10 || $length > 500) {
            return ProblemDetails::response(422, 'reason_invalid', 'Motivo no válido', 'El motivo debe tener entre 10 y 500 caracteres.', $requestId);
        }

        $adminToken = $this->tokens($request)->accessToken;
        $result = $this->impersonator->start($adminToken, (int) $userId, $reason, $requestId);
        $access = $result['data']['access_token'] ?? null;
        if ($result['status'] !== 200 || !is_string($access) || $access === '') {
            $this->logger->warning('user_impersonation_rejected', ['status' => $result['status'], 'code' => $result['code'], 'request_id' => $requestId]);

            return $this->upstreamFailure($result, $requestId);
        }

        $sessionId = (int) ($result['data']['session_id'] ?? 0);
        $now = time();
        $tokens = new TokenSet($access, '', $now + max(60, (int) ($result['data']['expires_in'] ?? 3600)));
        $context = $this->context->tryLoad($access, $requestId);
        if ($context === null) {
            // No se puede construir la identidad del suplantado: se cierra la sesión recién abierta y no se cambia nada.
            $this->impersonator->end($access, $requestId);
            $this->logger->warning('user_impersonation_context_failed', ['session_id' => $sessionId, 'request_id' => $requestId]);

            return ProblemDetails::response(502, 'upstream_error', 'Error del servicio', 'No se pudo cargar el perfil del usuario.', $requestId);
        }

        $target = is_array($result['data']['target'] ?? null) ? $result['data']['target'] : [];
        UserImpersonationState::begin(
            $session,
            $this->vault->seal($tokens),
            $context,
            ['id' => (int) $userId, 'name' => (string) ($target['name'] ?? ''), 'anagrafica_id' => (int) ($target['anagrafica_id'] ?? 0)],
            $sessionId,
            $tokens->expiresAt,
            $now,
        );
        $this->logger->info('user_impersonation_started', ['target_user_id' => (int) $userId, 'session_id' => $sessionId, 'request_id' => $requestId]);

        return $this->json($response, $this->state($session));
    }

    /** Clients de FindAir a los que se puede entrar como {user_id}. Solo el administrador real, no durante una suplantación. */
    public function findairClients(Request $request, ResponseInterface $response): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $this->session($request);
        if ($denied = $this->gate($session, $requestId)) {
            return $denied;
        }
        $userId = $request->getQueryParams()['user_id'] ?? null;
        if (!is_string($userId) || !ctype_digit($userId) || (int) $userId <= 0) {
            return ProblemDetails::response(422, 'invalid_user', 'Usuario no válido', 'user_id debe ser un entero positivo.', $requestId);
        }

        $result = $this->impersonator->findairClients($this->tokens($request)->accessToken, (int) $userId, $requestId);
        if ($result['status'] !== 200) {
            return $this->upstreamFailure($result, $requestId);
        }
        $clients = [];
        foreach (is_array($result['data']['clients'] ?? null) ? $result['data']['clients'] : [] as $client) {
            if (is_array($client) && isset($client['id'])) {
                $clients[] = ['id' => (int) $client['id'], 'name' => (string) ($client['name'] ?? ''), 'origin' => (string) ($client['origin'] ?? '')];
            }
        }

        return $this->json($response, ['clients' => $clients]);
    }

    /**
     * Pide un ticket para entrar a FindAir como {user_id} en el client {client_id}. NO cambia la sesión del administrador:
     * el ERP sigue siendo él. El ticket (60 s, un solo uso) solo se devuelve al SPA; ni se guarda en sesión ni se registra.
     */
    public function findairTicket(Request $request, ResponseInterface $response): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $this->session($request);
        if (!$this->csrf->tokenIsValid($request, $session)) {
            return ProblemDetails::response(403, 'csrf_invalid', 'Token CSRF no válido', null, $requestId);
        }
        if ($denied = $this->gate($session, $requestId)) {
            return $denied;
        }

        $body = json_decode((string) $request->getBody(), true);
        $userId = is_array($body) ? ($body['user_id'] ?? null) : null;
        $clientId = is_array($body) ? ($body['client_id'] ?? null) : null;
        $reason = is_array($body) && is_string($body['reason'] ?? null) ? trim($body['reason']) : '';
        if (!(is_int($userId) || (is_string($userId) && ctype_digit($userId))) || (int) $userId <= 0) {
            return ProblemDetails::response(422, 'invalid_user', 'Usuario no válido', 'user_id debe ser un entero.', $requestId);
        }
        if (!(is_int($clientId) || (is_string($clientId) && ctype_digit($clientId))) || (int) $clientId <= 0) {
            return ProblemDetails::response(422, 'invalid_client', 'Aplicación no válida', 'client_id debe ser un entero.', $requestId);
        }
        $length = mb_strlen($reason);
        if ($length < 10 || $length > 500) {
            return ProblemDetails::response(422, 'reason_invalid', 'Motivo no válido', 'El motivo debe tener entre 10 y 500 caracteres.', $requestId);
        }

        $result = $this->impersonator->findairTicket($this->tokens($request)->accessToken, (int) $userId, (int) $clientId, $reason, $requestId);
        $ticket = $result['data']['ticket'] ?? null;
        $entryUrl = $result['data']['entry_url'] ?? null;
        if ($result['status'] !== 200 || !is_string($ticket) || $ticket === '' || !is_string($entryUrl) || !str_starts_with($entryUrl, 'https://')) {
            // Sin el ticket en el log: solo el estado y el código.
            $this->logger->warning('user_impersonation_ticket_rejected', ['status' => $result['status'], 'code' => $result['code'], 'request_id' => $requestId]);

            return $this->upstreamFailure($result, $requestId);
        }
        $this->logger->info('user_impersonation_ticket_issued', ['target_user_id' => (int) $userId, 'client_id' => (int) $clientId, 'request_id' => $requestId]);

        return $this->json($response, [
            'ticket' => $ticket,
            'entry_url' => $entryUrl,
            'expires_in' => (int) ($result['data']['expires_in'] ?? 60),
            'client' => is_array($result['data']['client'] ?? null) ? $result['data']['client'] : new \stdClass(),
            'target' => is_array($result['data']['target'] ?? null) ? $result['data']['target'] : new \stdClass(),
        ]);
    }

    /** Termina la suplantación y devuelve la sesión al administrador real. */
    public function end(Request $request, ResponseInterface $response): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $this->session($request);
        if (!$this->csrf->tokenIsValid($request, $session)) {
            return ProblemDetails::response(403, 'csrf_invalid', 'Token CSRF no válido', null, $requestId);
        }
        $state = UserImpersonationState::get($session);
        if ($state === null) {
            return ProblemDetails::response(409, 'not_impersonating', 'No hay suplantación activa', null, $requestId);
        }

        // Se pide al backend cerrar la sesión con el token del suplantado; el resultado no impide volver.
        $target = $this->tokens($request);
        $ended = $this->impersonator->end($target->accessToken, $requestId);
        $this->oauth->revoke($target->accessToken, 'access_token');
        $this->logger->info('user_impersonation_ended', ['session_id' => (int) ($state['session_id'] ?? 0), 'upstream_status' => $ended['status'], 'request_id' => $requestId]);
        UserImpersonationState::restore($session);

        return $this->json($response, $this->state($session));
    }

    /** @return ResponseInterface|null respuesta de rechazo, o null si el administrador real puede continuar */
    private function gate(Session $session, string $requestId): ?ResponseInterface
    {
        if (UserImpersonationState::isActive($session)) {
            return ProblemDetails::response(409, 'already_impersonating', 'Suplantación en curso', 'Finalice la suplantación actual antes de iniciar otra.', $requestId);
        }
        $context = $session->get('context');
        if (!is_array($context) || !is_array($context['user'] ?? null) || ($context['user']['is_tmwe'] ?? false) !== true) {
            return ProblemDetails::response(403, 'not_tmwe', 'Acceso denegado', 'Solo el personal de TMWE puede suplantar usuarios.', $requestId);
        }

        return null;
    }

    /** @param array{status: int, data: array<string, mixed>, code: ?string} $result */
    private function upstreamFailure(array $result, string $requestId): ResponseInterface
    {
        // El backend no explica el motivo de un rechazo (evita enumerar usuarios): el BFF tampoco.
        return match (true) {
            $result['status'] === 404 => ProblemDetails::response(404, 'user_impersonation_unavailable', 'Función no disponible', null, $requestId),
            $result['status'] === 422 => ProblemDetails::response(422, 'reason_invalid', 'Motivo no válido', 'El motivo debe tener entre 10 y 500 caracteres.', $requestId),
            $result['status'] === 429 => ProblemDetails::response(429, 'rate_limited', 'Demasiados intentos', 'Espere un momento antes de volver a intentarlo.', $requestId),
            $result['status'] === 401 || $result['status'] === 403 => ProblemDetails::response(403, 'impersonation_not_allowed', 'Suplantación no permitida', 'No tiene permiso para suplantar a este usuario.', $requestId),
            default => ProblemDetails::response(502, 'upstream_error', 'Error del servicio', null, $requestId),
        };
    }

    /** @return array<string, mixed> */
    private function state(Session $session): array
    {
        return [
            'csrf_token' => $session->csrfToken(),
            'user' => is_array($session->get('context')['user'] ?? null) ? $session->get('context')['user'] : new \stdClass(),
            'capabilities' => is_array($session->get('context')['capabilities'] ?? null) ? $session->get('context')['capabilities'] : [],
            'user_impersonation' => UserImpersonationState::summary($session),
        ];
    }

    private function session(Request $request): Session
    {
        $session = $request->getAttribute('session');
        if (!$session instanceof Session) {
            throw new \LogicException('SessionMiddleware no está activo.');
        }

        return $session;
    }

    private function tokens(Request $request): TokenSet
    {
        $tokens = $request->getAttribute('tokens');
        if (!$tokens instanceof TokenSet) {
            throw new \LogicException('AuthMiddleware no está activo.');
        }

        return $tokens;
    }

    /** @param array<string, mixed> $payload */
    private function json(ResponseInterface $response, array $payload): ResponseInterface
    {
        $response->getBody()->write(json_encode($payload, JSON_THROW_ON_ERROR));

        return $response->withHeader('Content-Type', 'application/json; charset=utf-8')->withHeader('Cache-Control', 'no-store');
    }
}
