<?php

declare(strict_types=1);

namespace Findair\Bff\Proxy;

use Findair\Bff\Http\StreamingEmitter;
use Findair\Bff\Support\ProblemDetails;
use Psr\Http\Message\ResponseInterface;
use Psr\Log\LoggerInterface;
use Slim\Psr7\Response;

/**
 * Convierte la respuesta de tmwe_json en la respuesta del BFF: formato de error
 * único (RFC 9457) y solo las cabeceras que el navegador necesita.
 */
final class ResponseAdapter
{
    private const FORWARDED_HEADERS = ['content-type', 'content-disposition', 'content-length', 'retry-after'];

    /**
     * Validadores de cacheo (no el propio Cache-Control): se reenvian si el backend los pone explicitamente,
     * para no descartar un ETag/Last-Modified real si algun dia una ruta binaria lo usa. El Cache-Control en si
     * NUNCA se reenvia (ver forceNoStore más abajo) — ni en JSON ni en binario/stream — porque tmwe_json pone uno
     * de infraestructura (nivel de servidor, no por ruta) que llega igual en /auth que en un PDF de etiqueta;
     * confiar en el para JSON dejaba cacheado hasta 24h el estado de una expedicion que cambia en background
     * (p. ej. AWB/pickup asignados por el consumer de RabbitMQ) sin que la SPA lo notara, y confiar en el para
     * binarios (etiquetas, PDFs combinados) dejaba viendo la etiqueta de un courier anterior tras regenerarla con
     * otro courier, porque la URL no cambia entre generaciones (solo shipment_id/packages) y ningun controlador de
     * tmwe_api pone su propio Cache-Control/ETag en estas rutas.
     */
    private const CACHE_HEADERS = ['etag', 'last-modified'];

    /**
     * Códigos de error de la IA que tmwe_json publica en las rutas copilot (Ai_Request_Exception) y el texto
     * FIJO con el que se muestran. Lista cerrada: el cuerpo del backend nunca se reenvía en estos errores.
     */
    private const AI_ERRORS = [
        'AI_UNAVAILABLE' => 'El servicio de IA no está disponible temporalmente.',
        'AI_TIMEOUT' => 'El servicio de IA tardó demasiado en responder.',
        'AI_CREDENTIALS_MISSING' => 'La IA no está configurada para esta cuenta.',
        'AI_CREDENTIALS_INVALID' => 'La IA no está configurada correctamente para esta cuenta.',
        'AI_PROVIDER_ERROR' => 'El servicio de IA ha fallado.',
        'AI_BUDGET_EXCEEDED' => 'Se ha agotado el presupuesto de IA.',
        'AI_BAD_REQUEST' => 'El servicio de IA rechazó la petición.',
        'AI_PROTOCOL_UNSUPPORTED' => 'El servicio de IA no es compatible.',
        'AI_VOICE_UNAVAILABLE' => 'La voz no está disponible.',
        'AI_VOICE_RATE_LIMIT' => 'Demasiadas conversaciones de voz en la última hora.',
        'AI_VOICE_USER_QUOTA' => 'Has agotado tus minutos de voz de hoy.',
        'AI_VOICE_DAILY_QUOTA' => 'Se han agotado los minutos de voz de hoy.',
        'AI_VOICE_MONTHLY_QUOTA' => 'Se han agotado los minutos de voz del mes.',
        'AI_VOICE_PARTNER_QUOTA' => 'Se han agotado los minutos de voz de hoy de tu empresa.',
        'AI_VOICE_SESSION_LIMIT' => 'La conversación de voz terminó o alcanzó su límite.',
    ];

    /**
     * Fallos del courier que tmwe_api publica al generar la AWB y que la SPA debe distinguir de un error interno
     * (el operador puede reintentar). Lista cerrada, texto FIJO y solo los campos seguros de `error.details`.
     */
    private const COURIER_ERRORS = [
        'COURIER_UNAVAILABLE' => 'El courier no ha contestado a tiempo. No se ha reservado nada.',
    ];

    /** Campos de `error.details` de un fallo del courier que pueden llegar al navegador. */
    private const COURIER_SAFE_DETAILS = ['category', 'retryable', 'courier'];

    /**
     * Cobro con Checkout alojado (api_pay_payments): la pasarela no esta activa para el partner (503). Es un estado
     * funcional, no una averia: se conserva el 503 y el codigo para que la SPA lo explique. Lista cerrada, texto FIJO.
     * PAYMENT_PENDING_UNAVAILABLE (api_pay_pending_invoices): fallo de lectura de la lista de facturas pendientes. Se conserva
     * para que la pantalla muestre "no se pudo consultar" y nunca una lista vacia, que significaria "no debes nada".
     */
    private const PAYMENT_ERRORS = [
        'PAYMENT_GATEWAYS_NOT_ACTIVE' => 'El cobro online no está activo para esta cuenta.',
        'PAYMENT_PENDING_UNAVAILABLE' => 'No se pudieron consultar las facturas pendientes.',
        'PAYMENT_NOT_ACTIVE' => 'Los recargos y autorizaciones por pasarela no están activos en este entorno.',
        'PAYMENT_RETURN_URL_NOT_CONFIGURED' => 'La dirección de retorno del alta de autorización no está configurada.',
    ];

    /**
     * Prefijos de id de ruta (manifiesto) a los que se aplica cada tabla de PAYMENT_ERRORS: sin esto un 503 funcional
     * de cobro se disfrazaria de averia (502). `PAYMENT_NOT_ACTIVE` y `PAYMENT_RETURN_URL_NOT_CONFIGURED` solo aplican a
     * autorizaciones y recargos (interruptores PASARELAS_MODO / RECARGOS_MODO de tmwe_api): es un estado, no un fallo.
     */
    private const PAYMENT_ROUTE_PREFIXES = [
        'pay_payments.' => ['PAYMENT_GATEWAYS_NOT_ACTIVE'],
        'pay_pending_invoices.' => ['PAYMENT_PENDING_UNAVAILABLE'],
        'pay_authorizations.' => ['PAYMENT_NOT_ACTIVE', 'PAYMENT_RETURN_URL_NOT_CONFIGURED'],
        'pay_surcharges.' => ['PAYMENT_NOT_ACTIVE'],
    ];

    public function __construct(private readonly LoggerInterface $logger)
    {
    }

    public function adapt(ResponseInterface $upstream, Route $route, string $requestId): ResponseInterface
    {
        $status = $upstream->getStatusCode();

        if ($status >= 400) {
            return $this->fromUpstreamError($upstream, $status, $route, $requestId);
        }

        if ($route->legacyEnvelope && !$route->isBinaryOrStream()) {
            $rejected = $this->legacyRejection($upstream, $requestId);
            if ($rejected !== null) {
                return $rejected;
            }
        }

        $response = new Response($status, null, $upstream->getBody());
        foreach (self::FORWARDED_HEADERS as $name) {
            if ($upstream->hasHeader($name)) {
                $response = $response->withHeader($name, $upstream->getHeader($name));
            }
        }
        if ($route->isBinaryOrStream()) {
            foreach (self::CACHE_HEADERS as $name) {
                if ($upstream->hasHeader($name)) {
                    $response = $response->withHeader($name, $upstream->getHeader($name));
                }
            }
        }
        $response = $response->withHeader('Cache-Control', 'no-store');
        if ($route->response === 'stream') {
            // Sin búfer ni transformaciones intermedias; StreamingEmitter retira el marcador.
            $response = $response
                ->withoutHeader('Content-Length')
                ->withHeader('Cache-Control', 'no-cache, no-transform')
                ->withHeader('X-Accel-Buffering', 'no')
                ->withHeader(StreamingEmitter::MARKER, '1');
        }

        return $response;
    }

    private function fromUpstreamError(ResponseInterface $upstream, int $status, Route $route, string $requestId): ResponseInterface
    {
        $payload = $this->decode($upstream);
        $code = $this->pick($payload, ['error_code', 'code', 'error']);
        $detail = $this->pick($payload, ['message', 'detail', 'error_description', 'error']);

        $this->logger->warning('upstream_error', ['route' => $route->id, 'status' => $status, 'upstream_code' => $code, 'request_id' => $requestId]);

        // Rutas copilot: un fallo de IA conserva su código (429/5xx), con texto fijo y el estado coherente.
        $ai = $this->aiProblem($payload, $upstream, $status, $route, $requestId);
        if ($ai !== null) {
            return $ai;
        }

        // Courier sin respuesta (503): se conserva el codigo para que la SPA ofrezca reintentar.
        $courier = $this->courierProblem($payload, $upstream, $status, $requestId);
        if ($courier !== null) {
            return $courier;
        }

        // Cobro online sin pasarela activa (503): se conserva el codigo; el resto de 402/409/422 ya lo conserva el camino normal.
        $payment = $this->paymentProblem($payload, $status, $route, $requestId);
        if ($payment !== null) {
            return $payment;
        }

        // Postfacturación (P148): la postfactura no se pudo emitir (502). Es un fallo funcional que la SPA explica.
        $postcharge = $this->postchargeProblem($payload, $status, $route, $requestId);
        if ($postcharge !== null) {
            return $postcharge;
        }

        // 501: la función no está activa en este servidor (p. ej. el tiempo real de comunicación sin configurar,
        // COMM_NOT_IMPLEMENTED). No es una avería: se conserva el estado y el código para que la SPA use su alternativa
        // (polling) en vez de reintentar. Texto fijo; el del backend no sale.
        if ($status === 501) {
            $notImplemented = is_string($code) && preg_match('/^[A-Za-z0-9_]{1,64}$/', $code) === 1 ? $code : 'not_implemented';

            return ProblemDetails::response(501, $notImplemented, 'No disponible', 'Esta función no está activa en este servidor.', $requestId, ['error_code' => $notImplemented]);
        }

        if ($status >= 500) {
            // Nunca se filtra el detalle interno del backend.
            return ProblemDetails::response(502, 'upstream_error', 'Error del servicio', 'El servicio no pudo completar la operación.', $requestId);
        }

        $headers = [];
        if ($upstream->hasHeader('Retry-After')) {
            $headers['Retry-After'] = $upstream->getHeaderLine('Retry-After');
        }

        // Los campos del backend (details, errors, error_code…) viajan como miembros de extensión
        // (RFC 9457): la SPA los usa para pintar errores de validación por campo.
        $extra = self::extensions($payload);

        return match ($status) {
            401 => ProblemDetails::response(401, 'session_expired', 'Sesión no válida', 'Vuelva a iniciar sesión.', $requestId),
            403 => ProblemDetails::response(403, $code ?? 'forbidden', 'Acceso denegado', $detail, $requestId, $extra),
            404 => ProblemDetails::response(404, $code ?? 'not_found', 'No encontrado', $detail, $requestId, $extra),
            429 => ProblemDetails::response(429, 'rate_limited', 'Demasiadas solicitudes', $detail, $requestId, [], $headers),
            default => ProblemDetails::response($status, $code ?? 'request_rejected', 'Solicitud rechazada', $detail, $requestId, $extra),
        };
    }

    /**
     * 429 y 5xx de una ruta copilot con un `error_code` AI_* conocido. 4xx restantes siguen el camino normal
     * (ya conservan el código). Estado: 429 y 503/504 se mantienen; cualquier otro 5xx se publica como 502.
     *
     * @param array<string, mixed> $payload
     */
    private function aiProblem(array $payload, ResponseInterface $upstream, int $status, Route $route, string $requestId): ?ResponseInterface
    {
        if (!str_starts_with($route->id, 'copilot.') || ($status !== 429 && $status < 500)) {
            return null;
        }
        $aiCode = $payload['error_code'] ?? null;
        if (!is_string($aiCode) || !isset(self::AI_ERRORS[$aiCode])) {
            return null;
        }

        $headers = [];
        if ($upstream->hasHeader('Retry-After')) {
            $headers['Retry-After'] = mb_substr($upstream->getHeaderLine('Retry-After'), 0, 40);
        }
        $out = in_array($status, [429, 503, 504], true) ? $status : 502;
        $title = $status === 429 ? 'Límite de IA' : 'Servicio de IA';

        return ProblemDetails::response($out, $aiCode, $title, self::AI_ERRORS[$aiCode], $requestId, ['error_code' => $aiCode], $headers);
    }

    /**
     * api_booking_postcharge (P148): 502 POSTCHARGE_INVOICE_FAILED = la postfactura no se pudo emitir. Se conserva el
     * estado y el codigo (texto FIJO; el detalle del backend no sale) para que la SPA no lo confunda con una averia
     * generica. Cualquier otro 5xx de la ruta sigue siendo 502 upstream_error.
     *
     * @param array<string, mixed> $payload
     */
    private function postchargeProblem(array $payload, int $status, Route $route, string $requestId): ?ResponseInterface
    {
        if ($status !== 502 || !str_starts_with($route->id, 'booking_postcharge.')) {
            return null;
        }
        $error = is_array($payload['error'] ?? null) ? $payload['error'] : [];
        $code = $payload['error_code'] ?? ($error['code'] ?? null);
        if ($code !== 'POSTCHARGE_INVOICE_FAILED') {
            return null;
        }
        $text = 'No se pudo emitir la postfactura.';

        return ProblemDetails::response(502, $code, 'Postfactura no emitida', $text, $requestId, [
            'success' => false,
            'error_code' => $code,
            'error' => ['code' => $code, 'message' => $text],
        ]);
    }

    /**
     * 503 funcionales de cobro: PAYMENT_GATEWAYS_NOT_ACTIVE (pay_payments.*), PAYMENT_PENDING_UNAVAILABLE
     * (pay_pending_invoices.*), PAYMENT_NOT_ACTIVE y PAYMENT_RETURN_URL_NOT_CONFIGURED (pay_authorizations.*) y
     * PAYMENT_NOT_ACTIVE (pay_surcharges.*, incluido el cobro manual cuando RECARGOS_MODO no es ACTIVO). Cada codigo solo
     * se acepta en las rutas de su prefijo (PAYMENT_ROUTE_PREFIXES). Mantiene estado y codigo con texto fijo.
     *
     * @param array<string, mixed> $payload
     */
    private function paymentProblem(array $payload, int $status, Route $route, string $requestId): ?ResponseInterface
    {
        if ($status !== 503) {
            return null;
        }
        $allowed = null;
        foreach (self::PAYMENT_ROUTE_PREFIXES as $prefix => $codes) {
            if (str_starts_with($route->id, $prefix)) {
                $allowed = $codes;
                break;
            }
        }
        if ($allowed === null) {
            return null;
        }
        $error = is_array($payload['error'] ?? null) ? $payload['error'] : [];
        $code = $payload['error_code'] ?? ($error['code'] ?? null);
        if (!is_string($code) || !in_array($code, $allowed, true)) {
            return null;
        }
        $text = self::PAYMENT_ERRORS[$code];

        return ProblemDetails::response(503, $code, 'Cobro no disponible', $text, $requestId, [
            'success' => false,
            'error_code' => $code,
            'error' => ['code' => $code, 'message' => $text],
        ]);
    }

    private function courierProblem(array $payload, ResponseInterface $upstream, int $status, string $requestId): ?ResponseInterface
    {
        if ($status !== 503) {
            return null;
        }
        $error = is_array($payload['error'] ?? null) ? $payload['error'] : [];
        $code = $payload['error_code'] ?? ($error['code'] ?? null);
        if (!is_string($code) || !isset(self::COURIER_ERRORS[$code])) {
            return null;
        }
        $details = is_array($error['details'] ?? null) ? $error['details'] : [];
        $safe = array_intersect_key($details, array_flip(self::COURIER_SAFE_DETAILS));

        $headers = [];
        if ($upstream->hasHeader('Retry-After')) {
            $headers['Retry-After'] = mb_substr($upstream->getHeaderLine('Retry-After'), 0, 40);
        }
        $text = self::COURIER_ERRORS[$code];

        return ProblemDetails::response(503, $code, 'Courier no disponible', $text, $requestId, [
            'success' => false,
            'error_code' => $code,
            'error' => ['code' => $code, 'message' => $text, 'details' => $safe],
        ], $headers);
    }

    /**
     * Miembros del cuerpo del backend que se conservan; los reservados del problema no se pisan.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private static function extensions(array $payload): array
    {
        $reserved = ['type', 'title', 'status', 'detail', 'instance', 'code', 'request_id'];
        $extra = [];
        foreach ($payload as $key => $value) {
            if (is_string($key) && !in_array($key, $reserved, true) && (is_scalar($value) || is_array($value) || $value === null)) {
                $extra[$key] = $value;
            }
        }

        return $extra;
    }

    /** Algunos controladores heredados responden 200 con {"success": false}. */
    private function legacyRejection(ResponseInterface $upstream, string $requestId): ?ResponseInterface
    {
        $payload = $this->decode($upstream);
        if (($payload['success'] ?? null) !== false) {
            return null;
        }

        return ProblemDetails::response(
            422,
            $this->pick($payload, ['error_code', 'code']) ?? 'request_rejected',
            'Solicitud rechazada',
            $this->pick($payload, ['message', 'error']),
            $requestId,
        );
    }

    /** @return array<string, mixed> */
    private function decode(ResponseInterface $response): array
    {
        $body = $response->getBody();
        $size = $body->getSize();
        if ($size !== null && $size > 1_048_576) {
            return [];
        }
        $decoded = json_decode((string) $body, true);
        // Solo rebobinar si el cuerpo se va a reenviar tal cual (legacyRejection() lo reutiliza para la
        // respuesta final). Las rutas binarias/stream (etiquetas, PDFs) piden el cuerpo a Guzzle con
        // `stream: true`: ese stream NO es "seekable", y rewind() lanzaba RuntimeException sin capturar
        // en cuanto el backend devolvia un error (p. ej. 404 por falta de fichero) en una de esas rutas.
        if ($body->isSeekable()) {
            $body->rewind();
        }

        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @param array<string, mixed> $payload
     * @param list<string> $keys
     */
    private function pick(array $payload, array $keys): ?string
    {
        // tmwe_api: error canónico {error:{code,message}}; los alias planos error_code/message están deprecados.
        $nested = is_array($payload['error'] ?? null) ? $payload['error'] : [];
        $payload += array_filter(['error_code' => $nested['code'] ?? null, 'message' => $nested['message'] ?? null], 'is_string');
        foreach ($keys as $key) {
            if (isset($payload[$key]) && is_string($payload[$key]) && $payload[$key] !== '') {
                return mb_substr($payload[$key], 0, 300);
            }
        }

        return null;
    }
}
