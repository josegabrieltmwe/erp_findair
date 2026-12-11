<?php

declare(strict_types=1);

namespace Findair\Bff\Http\Middleware;

use Findair\Bff\Auth\TokenRefresher;
use Findair\Bff\Auth\UserImpersonationState;
use Findair\Bff\Session\Session;
use Findair\Bff\Support\ProblemDetails;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface as Handler;

/**
 * Exige sesión con tokens y los refresca antes de que caduquen.
 */
final class AuthMiddleware implements MiddlewareInterface
{
    public function __construct(private readonly TokenRefresher $refresher)
    {
    }

    public function process(Request $request, Handler $handler): ResponseInterface
    {
        $requestId = (string) $request->getAttribute('request_id', '');
        $session = $request->getAttribute('session');

        if (!$session instanceof Session || !$session->isAuthenticated()) {
            return ProblemDetails::response(401, 'unauthenticated', 'Sesión no iniciada', 'Inicie sesión para continuar.', $requestId);
        }

        // Una sesión abierta con un OTP (sin usuario) solo puede usar el proxy; la suplantación y demás son de usuarios.
        if ($session->isOtp() && !str_starts_with($request->getUri()->getPath(), '/bff/v1/')) {
            return ProblemDetails::response(403, 'otp_scope', 'Acceso no permitido', null, $requestId);
        }

        // Suplantación de usuario: el token del suplantado no tiene refresh token. Al caducar no se cierra la sesión:
        // se devuelve al administrador real y la SPA recarga su estado.
        if (UserImpersonationState::isActive($session)) {
            $current = $this->refresher->current($session);
            if ($current === null || $current->expiresWithin(0, time())) {
                UserImpersonationState::restore($session);

                return ProblemDetails::response(409, 'impersonation_expired', 'Suplantación terminada', 'La suplantación ha caducado; se ha vuelto a su usuario.', $requestId);
            }

            return $handler->handle($request->withAttribute('tokens', $current));
        }

        $tokens = $this->refresher->ensureFresh($session, time());
        if ($tokens === null) {
            $session->destroy();

            return ProblemDetails::response(401, 'session_expired', 'Sesión no válida', 'Vuelva a iniciar sesión.', $requestId);
        }

        return $handler->handle($request->withAttribute('tokens', $tokens));
    }
}
