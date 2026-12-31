<?php

declare(strict_types=1);

namespace Findair\Bff\Proxy;

use Findair\Bff\Auth\TokenProbe;
use Findair\Bff\Auth\TokenVault;
use Findair\Bff\Auth\TokenRefresher;
use Findair\Bff\Auth\TokenSet;
use Findair\Bff\Auth\UserImpersonationState;
use Findair\Bff\Http\CsrfGuard;
use Findair\Bff\Http\ImpersonationController;
use Findair\Bff\Impersonation\EffectivePartner;
use Findair\Bff\Session\Session;
use Findair\Bff\Settings;
use Findair\Bff\Support\ClientIp;
use Findair\Bff\Support\ProblemDetails;
use Findair\Bff\Throttle\Throttler;
use GuzzleHttp\ClientInterface;
use GuzzleHttp\Exception\ConnectException;
use GuzzleHttp\Exception\TransferException;
use GuzzleHttp\Psr7\Request as UpstreamRequest;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Log\LoggerInterface;

/**
 * Reenvía a tmwe_json solo lo que figura en el manifiesto, con el Bearer del usuario.
 */
final class ProxyController
{
    private readonly ClientIp $clientIp;

    public function __construct(
        private readonly RouteManifest $manifest,
        private readonly UpstreamUrl $urls,
        private readonly ClientInterface $http,
        private readonly TokenRefresher $refresher,
        private readonly ResponseAdapter $adapter,
        private readonly CsrfGuard $csrf,
        private readonly LoggerInterface $logger,
        private readonly Settings $settings,
        private readonly UpstreamStreamer $streamer,
        private readonly TokenProbe $probe,
        private readonly Throttler $throttler,
        private readonly TokenVault $vault,
    ) {
        $this->clientIp = new ClientIp($settings->trustedProxies);
    }

    /** @param array<string, string> $args */
    public function __invoke(Request $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $started = microtime(true);
        $requestId = (string) $request->getAttribute('request_id', '');
        $path = '/' . ltrim($args['path'] ?? '', '/');

        $match = $this->manifest->match($request->getMethod(), '/' . ltrim($path, '/'));
        if ($match === null) {
            return $this->manifest->pathExists($path)
                ? ProblemDetails::response(405, 'method_not_allowed', 'Método no permitido', null, $requestId)
                : ProblemDetails::response(404, 'route_not_found', 'Ruta no encontrada', null, $requestId);
        }
        $route = $match['route'];

        if ($this->isDenied($request->getMethod(), $route->action)) {
            $this->logger->warning('action_denied', ['route' => $route->id, 'action' => $route->action, 'request_id' => $requestId]);

            return ProblemDetails::response(403, 'action_blocked', 'Acción bloqueada en este entorno', 'Bloqueada por UPSTREAM_DENY_ACTIONS.', $requestId);
        }

        /** @var Session $session */
        $session = $request->getAttribute('session');
        /** @var TokenSet $tokens */
        $tokens = $request->getAttribute('tokens');
        // Alcance de la sesión: la de OTP solo llega a rutas de SU tipo de recurso, y una de usuario nunca a esas rutas.
        $grant = $session->grant();
        if (($grant['type'] ?? null) !== $route->otp) {
            $this->logger->warning('otp_scope_mismatch', ['route' => $route->id, 'request_id' => $requestId]);

            return ProblemDetails::response(403, 'otp_scope', 'Acceso no permitido', null, $requestId);
        }

        if ($route->csrf && !$this->csrf->tokenIsValid($request, $session)) {
            return ProblemDetails::response(403, 'csrf_invalid', 'Token CSRF no válido', null, $requestId);
        }

        $body = $this->readBody($request, $route->maxBody);
        if ($body === null) {
            return ProblemDetails::response(413, 'payload_too_large', 'Cuerpo demasiado grande', null, $requestId);
        }
        if ($grant !== null && $route->multipart) {
            // Una subida. PHP ya consumió el cuerpo `multipart/form-data` (php://input queda vacío): el fichero llega parseado y se
            // reconstruye con SOLO el campo `file`. Los demás campos del formulario se descartan: el recurso va en la query.
            $upload = $this->rebuildUpload($request, $body, $route->maxBody, $requestId);
            if ($upload instanceof ResponseInterface) {
                return $upload;
            }
            [$body, $contentType] = $upload;
            $request = $request->withHeader('Content-Type', $contentType);
        } elseif ($grant === null && $body === '' && $this->isMultipartForm($request)) {
            // Subida con sesión de usuario: PHP ya consumió el cuerpo (php://input queda vacío) y lo entrega troceado.
            $form = $this->rebuildForm($request, $route->maxBody, $requestId);
            if ($form instanceof ResponseInterface) {
                return $form;
            }
            [$body, $contentType] = $form;
            $request = $request->withHeader('Content-Type', $contentType);
        } elseif ($grant !== null && $body !== '') {
            // Sesión de OTP: el navegador no decide a qué recurso accede. El API ya lee id y otp solo de la query, pero aquí se
            // quitan también del cuerpo JSON (defensa en profundidad) y solo se admite JSON.
            $clean = $this->withoutGrantKeys($body, $request->getHeaderLine('Content-Type'));
            if ($clean === null) {
                return ProblemDetails::response(415, 'unsupported_media_type', 'Formato no admitido', 'Se espera un objeto JSON.', $requestId);
            }
            $body = $clean;
        }

        $bodyError = $this->checkBodyEnum($route, $body, $requestId);
        if ($bodyError !== null) {
            return $bodyError;
        }

        $lease = null;
        if ($route->throttle !== null) {
            $lease = $this->throttler->enter($route->throttle, $this->userKey($session), $this->clientIp->resolve($request), $requestId, (int) ceil($route->timeout) * 2); // x2: un 401 puede reenviar tras refrescar el token
            if ($lease->rejection !== null) {
                return $lease->rejection;
            }
        }

        try {
            return $this->forward($request, $route, $match['params'], $session, $tokens, $body, $requestId, $started);
        } finally {
            $lease?->release();
        }
    }

    /** @param array<string, string> $params */
    private function forward(Request $request, Route $route, array $params, Session $session, TokenSet $tokens, string $body, string $requestId, float $started): ResponseInterface
    {
        $impersonate = ImpersonationController::impersonatedPartner($session);
        $query = $this->buildQuery($request, $route, $params);
        $grant = $session->grant();
        if ($grant !== null) {
            // El navegador no decide a qué recurso accede: id y OTP salen de la concesión de la sesión.
            $otp = is_string($grant['otp'] ?? null) ? $this->vault->openString($grant['otp']) : null;
            if ($otp === null) {
                return ProblemDetails::response(403, 'otp_scope', 'Acceso no permitido', null, $requestId);
            }
            $query['id'] = (string) (int) ($grant['id'] ?? 0);
            $query['otp'] = $otp;
        }
        $url = $this->urls->internal($route->action, $query);

        try {
            $upstream = $this->sendWithConnectRetry($request, $route, $url, $tokens, $body, $requestId, $impersonate);
            if ($upstream->getStatusCode() === 401 && UserImpersonationState::isActive($session) && !$this->probe->accepts($tokens->accessToken, $requestId)) {
                // Sin refresh token: si el backend ya no acepta el token (IMPERSONATION_REVOKED, caducado, revocado) acaba la suplantación.
                // Un 401 de una ruta que solo rechaza al suplantado sigue el camino normal (routeDenied).
                UserImpersonationState::restore($session);
                $this->logger->warning('user_impersonation_revoked', ['route' => $route->id, 'request_id' => $requestId]);
                $upstream->getBody()->close();

                return ProblemDetails::response(409, 'impersonation_revoked', 'Suplantación terminada', 'El backend ya no permite la suplantación; se ha vuelto a su usuario.', $requestId);
            }
            if ($upstream->getStatusCode() === 401) {
                // ¿Token muerto o ruta que rechaza al usuario? Solo en el primer caso se renueva o se cierra la sesión.
                if (!$tokens->expiresWithin(60, time()) && $this->probe->accepts($tokens->accessToken, $requestId)) {
                    if ($impersonate !== null) {
                        // El token vale sin la cabecera: el backend rechaza la suplantación (scope revocado, partner dado de baja).
                        $session->forget('impersonation');
                        $this->logger->warning('impersonation_revoked', ['partner_id' => $impersonate, 'route' => $route->id, 'request_id' => $requestId]);

                        return ProblemDetails::response(403, 'impersonation_revoked', 'Suplantación terminada', 'El backend ya no permite actuar como ese partner; se ha vuelto a su perfil.', $requestId);
                    }

                    return $this->routeDenied($route, $requestId);
                }
                $renewed = $this->refresher->ensureFresh($session, time(), true, $tokens->accessToken);
                if ($renewed === null) {
                    $session->destroy();

                    return ProblemDetails::response(401, 'session_expired', 'Sesión no válida', 'Vuelva a iniciar sesión.', $requestId);
                }
                $upstream = $this->sendWithConnectRetry($request, $route, $url, $renewed, $body, $requestId, $impersonate);
                if ($upstream->getStatusCode() === 401) {
                    return $this->routeDenied($route, $requestId);
                }
            }
        } catch (ConnectException) {
            return ProblemDetails::response(504, 'upstream_unreachable', 'Servicio no disponible', null, $requestId);
        } catch (TransferException $e) {
            $this->logger->error('upstream_transfer_failed', ['route' => $route->id, 'request_id' => $requestId, 'error' => $e::class]);

            return ProblemDetails::response(502, 'upstream_error', 'Error del servicio', null, $requestId);
        }

        if ($impersonate !== null && $route->checkEffectivePartner && EffectivePartner::isCheckable($upstream, !$route->isBinaryOrStream()) && !EffectivePartner::matches($upstream, $impersonate)) {
            // B1/C11: el backend no confirma que atendió como el partner pedido. No se entrega la respuesta.
            EffectivePartner::logMismatch($this->logger, $route->id, $impersonate, $upstream, $requestId);
            $upstream->getBody()->close();

            return ProblemDetails::response(502, 'effective_partner_mismatch', 'Partner efectivo no confirmado', 'El servicio no confirmó que la respuesta corresponda al partner seleccionado; se descarta.', $requestId);
        }

        $adapted = $this->adapter->adapt($upstream, $route, $requestId);
        $this->logger->info('proxy', [
            'route' => $route->id,
            'status' => $adapted->getStatusCode(),
            'ms' => (int) ((microtime(true) - $started) * 1000),
            'request_id' => $requestId,
        ]);

        return $adapted;
    }

    /** Valida campos JSON del cuerpo contra la lista cerrada del manifiesto (`body_enum`). */
    private function checkBodyEnum(Route $route, string $body, string $requestId): ?ResponseInterface
    {
        if ($route->bodyEnum === []) {
            return null;
        }
        $decoded = json_decode($body, true);
        if (!is_array($decoded) || array_is_list($decoded)) {
            return ProblemDetails::response(400, 'invalid_body', 'Cuerpo no válido', 'Se esperaba un objeto JSON.', $requestId);
        }
        foreach ($route->bodyEnum as $field => $allowed) {
            $value = $decoded[$field] ?? null;
            if (!is_string($value) || !in_array($value, $allowed, true)) {
                return ProblemDetails::response(400, 'invalid_body', 'Cuerpo no válido', "Valor no permitido en '{$field}'.", $requestId);
            }
        }

        return null;
    }

    /** Identidad estable para los límites: el usuario real (no el partner suplantado); si falta, la sesión. */
    private function userKey(Session $session): string
    {
        $context = $session->get('context');
        $user = is_array($context) && is_array($context['user'] ?? null) ? $context['user'] : [];
        $name = is_string($user['username'] ?? null) ? $user['username'] : '';

        return $name !== '' ? 'user:' . $name : 'session:' . $session->id();
    }

    /** El backend rechaza esta operación con 401 aunque la sesión es válida: se informa como 403 y no se cierra la sesión. */
    private function routeDenied(Route $route, string $requestId): ResponseInterface
    {
        $this->logger->warning('upstream_401_with_valid_token', ['route' => $route->id, 'request_id' => $requestId]);

        return ProblemDetails::response(403, 'upstream_unauthorized', 'Acceso denegado', 'El servicio no autoriza esta operación.', $requestId);
    }

    /** Lista de bloqueo por entorno: solo afecta a métodos que cambian estado. */
    private function isDenied(string $method, string $action): bool
    {
        if (in_array(strtoupper($method), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return false;
        }
        foreach ($this->settings->denyActions as $pattern) {
            if (fnmatch($pattern, $action)) {
                return true;
            }
        }

        return false;
    }

    /**
     * N49 (collaudo 16/11): tras una pausa, la primera conexion al json puede fallar
     * con ConnectException (504 "upstream_unreachable") y la siguiente ya funciona.
     * El fallo ocurre en el *connect*, antes de enviar nada, asi que reintentar una
     * vez es seguro incluso para escrituras (POST). No arregla la causa de fondo
     * (sin confirmar: posible connect/DNS intermitente via el hostname publico del
     * upstream), solo evita que el usuario vea el 504 cuando un segundo intento basta.
     */
    private function sendWithConnectRetry(Request $request, Route $route, string $url, TokenSet $tokens, string $body, string $requestId, ?int $impersonate, bool $isRetry = false): ResponseInterface
    {
        try {
            return $this->send($request, $route, $url, $tokens, $body, $requestId, $impersonate);
        } catch (ConnectException $e) {
            if ($isRetry || $this->timedOutAfterConnecting($e)) {
                throw $e;
            }
            $this->logger->warning('upstream_connect_retry', ['route' => $route->id, 'request_id' => $requestId]);

            return $this->sendWithConnectRetry($request, $route, $url, $tokens, $body, $requestId, $impersonate, true);
        }
    }

    /**
     * Guzzle lanza ConnectException también cuando se agota el tiempo esperando la respuesta
     * (cURL 28). Ahí la petición ya llegó al backend y puede seguir ejecutándose: reenviarla
     * duplicaría la escritura (la facturación mensual se lanzó dos veces el 09/12). Solo se
     * reintenta si la conexión nunca llegó a establecerse.
     */
    private function timedOutAfterConnecting(ConnectException $e): bool
    {
        $ctx = $e->getHandlerContext();

        return (int) ($ctx['errno'] ?? 0) === 28 && (float) ($ctx['connect_time'] ?? 0) > 0.0;
    }

    private function send(Request $request, Route $route, string $url, TokenSet $tokens, string $body, string $requestId, ?int $impersonate = null): ResponseInterface
    {
        $headers = [
            'Authorization' => 'Bearer ' . $tokens->accessToken,
            'Accept' => $request->getHeaderLine('Accept') !== '' ? $request->getHeaderLine('Accept') : 'application/json',
            'X-Request-Id' => $requestId,
            'traceparent' => (string) $request->getAttribute('traceparent', ''),
        ];
        if ($impersonate !== null) {
            $headers['X-Impersonate-Partner-Id'] = (string) $impersonate;
        }
        $lang = $request->getHeaderLine('X-Tmwe-Lang');
        if (preg_match('/^[a-z]{2}(-[A-Za-z]{2})?$/', $lang) === 1) {
            $headers['X-Tmwe-Lang'] = $lang;
        }
        // Presencia: identificador de la pestaña. Con él el API sabe que hay latido (distingue «ausente»).
        $instance = $request->getHeaderLine('X-Client-Instance');
        if (preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iD', $instance) === 1) {
            $headers['X-Client-Instance'] = $instance;
        }
        $ip = $this->clientIp->resolve($request);
        if ($ip !== '') {
            $headers['X-Forwarded-For'] = $ip;
        }
        if ($body !== '' && $request->getHeaderLine('Content-Type') !== '') {
            $headers['Content-Type'] = $request->getHeaderLine('Content-Type');
        }

        $upstreamRequest = new UpstreamRequest($route->upstreamMethod, $url, array_filter($headers, static fn (string $v): bool => $v !== ''), $body !== '' ? $body : null);

        if ($route->response === 'stream') {
            // Streams (SSE): sin límite total; el timeout del manifiesto es el silencio tolerado.
            return $this->streamer->open($upstreamRequest, $route->timeout, $this->settings->upstreamConnectTimeout);
        }

        return $this->http->send($upstreamRequest, [
            'stream' => $route->isBinaryOrStream(),
            'timeout' => $route->timeout,
            'http_errors' => false,
            'allow_redirects' => false,
        ]);
    }

    /**
     * @param array<string, string> $pathValues
     * @return array<string, scalar|array<mixed>>
     */
    private function buildQuery(Request $request, Route $route, array $pathValues): array
    {
        $query = $route->staticQuery;
        $incoming = $request->getQueryParams();
        if ($route->forwardAllQuery) {
            foreach ($incoming as $key => $value) {
                if ($key !== 'action' && (is_string($value) || is_array($value))) {
                    $query[(string) $key] = $value;
                }
            }
        }
        foreach ($route->forwardQuery as $key) {
            if (isset($incoming[$key]) && (is_string($incoming[$key]) || is_array($incoming[$key]))) {
                $query[$key] = $incoming[$key];
            }
        }
        foreach ($route->pathParams as $segment => $upstreamName) {
            $query[$upstreamName] = $pathValues[$segment];
        }

        return $query;
    }

    /**
     * Cuerpo de una subida de una sesión de OTP.
     *
     * Con ficheros ya parseados por PHP (lo normal en FPM) se vuelve a codificar solo `file`, con su nombre y tipo; sin ellos (entornos que
     * no parsean el multipart, pruebas) se acepta el cuerpo crudo si es `multipart/form-data`.
     *
     * @return array{0: string, 1: string}|ResponseInterface cuerpo y Content-Type, o el rechazo
     */
    private function rebuildUpload(Request $request, string $rawBody, int $max, string $requestId): array|ResponseInterface
    {
        $files = $request->getUploadedFiles();
        if ($files === []) {
            if ($rawBody === '' || !str_starts_with(strtolower($request->getHeaderLine('Content-Type')), 'multipart/form-data')) {
                return ProblemDetails::response(415, 'unsupported_media_type', 'Formato no admitido', 'Se espera un fichero (multipart/form-data).', $requestId);
            }

            return [$rawBody, $request->getHeaderLine('Content-Type')];
        }
        $file = $files['file'] ?? null;
        if (!$file instanceof \Psr\Http\Message\UploadedFileInterface) {
            return ProblemDetails::response(400, 'invalid_upload', 'Subida no válida', 'Falta el campo «file».', $requestId);
        }
        if ($file->getError() === UPLOAD_ERR_INI_SIZE || $file->getError() === UPLOAD_ERR_FORM_SIZE || ($file->getSize() ?? 0) > $max) {
            return ProblemDetails::response(413, 'payload_too_large', 'Cuerpo demasiado grande', null, $requestId);
        }
        if ($file->getError() !== UPLOAD_ERR_OK) {
            return ProblemDetails::response(400, 'invalid_upload', 'Subida no válida', null, $requestId);
        }
        $multipart = new \GuzzleHttp\Psr7\MultipartStream([[
            'name' => 'file',
            'contents' => $file->getStream(),
            'filename' => $file->getClientFilename() ?? 'file',
            'headers' => ['Content-Type' => $file->getClientMediaType() ?? 'application/octet-stream'],
        ]]);

        return [(string) $multipart, 'multipart/form-data; boundary=' . $multipart->getBoundary()];
    }

    private function isMultipartForm(Request $request): bool
    {
        return $request->getMethod() === 'POST' && str_starts_with(strtolower($request->getHeaderLine('Content-Type')), 'multipart/form-data');
    }

    /**
     * Vuelve a montar un formulario con todos sus campos y ficheros. El límite de la ruta se aplica a lo que llega (PHP no
     * deja medir el cuerpo original): el contenido, y la longitud declarada si PHP descartó todo por `post_max_size`.
     *
     * @return array{0: string, 1: string}|ResponseInterface cuerpo y Content-Type, o el rechazo
     */
    private function rebuildForm(Request $request, int $max, string $requestId): array|ResponseInterface
    {
        $tooLarge = ProblemDetails::response(413, 'payload_too_large', 'Cuerpo demasiado grande', null, $requestId);
        $fields = $request->getParsedBody();
        $parts = [];
        $size = 0;
        foreach ($this->flatten(is_array($fields) ? $fields : []) as $name => $value) {
            if (!is_scalar($value) && $value !== null) {
                continue;
            }
            $size += strlen((string) $value);
            $parts[] = ['name' => $name, 'contents' => (string) $value];
        }
        foreach ($this->flatten($request->getUploadedFiles()) as $name => $file) {
            if (!$file instanceof \Psr\Http\Message\UploadedFileInterface || $file->getError() === UPLOAD_ERR_NO_FILE) {
                continue;
            }
            if ($file->getError() === UPLOAD_ERR_INI_SIZE || $file->getError() === UPLOAD_ERR_FORM_SIZE) {
                return $tooLarge;
            }
            if ($file->getError() !== UPLOAD_ERR_OK) {
                return ProblemDetails::response(400, 'invalid_upload', 'Subida no válida', null, $requestId);
            }
            $size += $file->getSize() ?? 0;
            if ($size > $max) {
                return $tooLarge;
            }
            $parts[] = [
                'name' => $name,
                'contents' => $file->getStream(),
                'filename' => $file->getClientFilename() ?? 'file',
                'headers' => ['Content-Type' => $file->getClientMediaType() ?? 'application/octet-stream'],
            ];
        }
        if ($size > $max || ($parts === [] && (int) $request->getHeaderLine('Content-Length') > $max)) {
            return $tooLarge;
        }
        if ($parts === []) {
            return ProblemDetails::response(400, 'invalid_upload', 'Subida no válida', 'El formulario llegó vacío.', $requestId);
        }
        $multipart = new \GuzzleHttp\Psr7\MultipartStream($parts);

        return [(string) $multipart, 'multipart/form-data; boundary=' . $multipart->getBoundary()];
    }

    /**
     * `['tags' => ['a', 'b']]` → `['tags[0]' => 'a', 'tags[1]' => 'b']`, como los nombres de un formulario.
     *
     * @param array<array-key, mixed> $values
     * @return array<string, mixed>
     */
    private function flatten(array $values, string $prefix = ''): array
    {
        $flat = [];
        foreach ($values as $key => $value) {
            $name = $prefix === '' ? (string) $key : "{$prefix}[{$key}]";
            if (is_array($value)) {
                $flat += $this->flatten($value, $name);
            } else {
                $flat[$name] = $value;
            }
        }

        return $flat;
    }

    /** Cuerpo JSON de una sesión de OTP sin las claves que identifican el recurso; null si no es un objeto JSON. */
    private function withoutGrantKeys(string $body, string $contentType): ?string
    {
        if (!str_starts_with(strtolower($contentType), 'application/json')) {
            return null;
        }
        $decoded = json_decode($body, true);
        if (!is_array($decoded) || ($decoded !== [] && array_is_list($decoded))) {
            return null;
        }
        unset($decoded['id'], $decoded['otp'], $decoded['type']);

        return json_encode($decoded, JSON_THROW_ON_ERROR);
    }

    private function readBody(Request $request, int $max): ?string
    {
        if (in_array($request->getMethod(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return '';
        }
        $size = $request->getBody()->getSize();
        if ($size !== null && $size > $max) {
            return null;
        }
        $body = $request->getBody();
        $body->rewind();
        // php://input entrega como mucho ~8 KiB por lectura: un único read() truncaba en silencio los
        // cuerpos mayores (y el límite nunca saltaba). Se lee hasta EOF o hasta pasar el máximo.
        $data = '';
        while (!$body->eof() && strlen($data) <= $max) {
            $chunk = $body->read(min(65536, $max + 1 - strlen($data)));
            if ($chunk === '') {
                break;
            }
            $data .= $chunk;
        }

        return strlen($data) > $max ? null : $data;
    }
}
