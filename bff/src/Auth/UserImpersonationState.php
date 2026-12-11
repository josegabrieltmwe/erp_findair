<?php

declare(strict_types=1);

namespace Findair\Bff\Auth;

use Findair\Bff\Session\Session;

/**
 * Estado de la suplantación de usuario dentro de la sesión del BFF.
 *
 * Al empezar, `tokens` y `context` pasan a ser los del suplantado y los del administrador real se guardan aquí
 * (sellados, igual que `tokens`). Al terminar se devuelven tal cual: el navegador conserva su cookie y vuelve
 * a ser quien de verdad se autenticó. Clave de sesión: `user_impersonation`.
 */
final class UserImpersonationState
{
    public const KEY = 'user_impersonation';

    /** @return array<string, mixed>|null */
    public static function get(Session $session): ?array
    {
        $state = $session->get(self::KEY);

        return is_array($state) && is_string($state['actor_tokens'] ?? null) && is_array($state['actor_context'] ?? null) ? $state : null;
    }

    public static function isActive(Session $session): bool
    {
        return self::get($session) !== null;
    }

    /**
     * @param array<string, mixed> $targetContext
     * @param array<string, mixed> $target {id, name, anagrafica_id}
     */
    public static function begin(Session $session, string $sealedTargetTokens, array $targetContext, array $target, int $sessionId, int $expiresAt, ?int $now = null): void
    {
        $now ??= time();
        $session->set(self::KEY, [
            'actor_tokens' => (string) $session->get('tokens'),
            'actor_context' => $session->get('context') ?? [],
            'target' => $target,
            'session_id' => $sessionId,
            'started_at' => $now,
            'expires_at' => $expiresAt,
        ]);
        $session->set('tokens', $sealedTargetTokens);
        $session->set('context', $targetContext);
        // La suplantación de partner del administrador no se arrastra a la identidad suplantada.
        $session->forget('impersonation');
        self::rotate($session);
    }

    /**
     * Si la suplantación ya caducó, vuelve al administrador (sin refresh token no hay forma de seguir). La lee la SPA
     * al arrancar: así una recarga tras la cuenta atrás no ve una suplantación muerta.
     */
    public static function expireIfDue(Session $session, int $now): bool
    {
        $state = self::get($session);
        if ($state === null || (int) ($state['expires_at'] ?? 0) > $now) {
            return false;
        }

        return self::restore($session);
    }

    /** Devuelve la sesión al administrador real. false si no había suplantación. */
    public static function restore(Session $session): bool
    {
        $state = self::get($session);
        if ($state === null) {
            return false;
        }
        $session->set('tokens', $state['actor_tokens']);
        $session->set('context', $state['actor_context']);
        $session->forget(self::KEY);
        $session->forget('impersonation');
        self::rotate($session);

        return true;
    }

    /** Nuevo identificador de sesión y nuevo CSRF en cada cambio de identidad (nada del anterior sirve). */
    private static function rotate(Session $session): void
    {
        $session->regenerate();
        $session->set('csrf', bin2hex(random_bytes(32)));
    }

    /**
     * Resumen para la SPA: quién suplanta a quién y hasta cuándo.
     *
     * @return array{active: true, actor: array{name: string, username: string}, target: array{id: int, name: string, anagrafica_id: int}, started_at: int, expires_at: int}|null
     */
    public static function summary(Session $session): ?array
    {
        $state = self::get($session);
        if ($state === null) {
            return null;
        }
        $actor = is_array($state['actor_context']['user'] ?? null) ? $state['actor_context']['user'] : [];
        $target = is_array($state['target'] ?? null) ? $state['target'] : [];

        return [
            'active' => true,
            'actor' => ['name' => (string) ($actor['name'] ?? ''), 'username' => (string) ($actor['username'] ?? '')],
            'target' => ['id' => (int) ($target['id'] ?? 0), 'name' => (string) ($target['name'] ?? ''), 'anagrafica_id' => (int) ($target['anagrafica_id'] ?? 0)],
            'started_at' => (int) ($state['started_at'] ?? 0),
            'expires_at' => (int) ($state['expires_at'] ?? 0),
        ];
    }
}
