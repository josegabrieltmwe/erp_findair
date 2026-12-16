<?php

declare(strict_types=1);

namespace Findair\Bff\Tests;

use Findair\Bff\Auth\TokenSet;
use GuzzleHttp\Psr7\Response as UpstreamResponse;

/** Suplantación de USUARIO por el personal TMWE (ver api/docs/03-diseno/suplantacion_usuario/PLAN.md). */
final class UserImpersonationTest extends AppTestCase
{
    private const START_OK = '{"success":true,"data":{"access_token":"target-token","token_type":"Bearer","expires_in":3600,"session_id":7,"target":{"id":900,"name":"Ana Cliente","anagrafica_id":9069}}}';
    private const TARGET_CONTEXT = '{"user":{"username":"ana","name":"Ana Cliente","idanagfrc":9069},"capabilities":["clients"]}';
    private const USERS = '{"success":true,"data":{"users":[{"id":900,"name":"Ana Cliente","login":"ana","email":"a@x.test","eligible":true,"reason":null}]}}';

    protected array $extraEnv = ['UPSTREAM_CONTEXT_ACTION' => 'get_ops_bootstrap'];

    private function adminSession(): string
    {
        return $this->loginSession(null, ['user' => ['username' => 'jose', 'name' => 'Jose Admin', 'partner_id' => 1, 'is_tmwe' => true], 'capabilities' => ['tmwe', 'clients']]);
    }

    /** @return array<string, mixed> sesión guardada (falla si no existe) */
    private function stored(string $sid): array
    {
        $data = $this->store->load($sid);
        self::assertIsArray($data, 'la sesión debe existir');

        return $data;
    }

    private function accessOf(string $sealed): string
    {
        $tokens = $this->vault->open($sealed);
        self::assertNotNull($tokens);

        return $tokens->accessToken;
    }

    private function start(string $sid, string $body = '{"user_id":900,"reason":"Revisar la factura de octubre"}'): \Psr\Http\Message\ResponseInterface
    {
        return $this->send($this->request('POST', '/bff/impersonation/user', $sid, $this->unsafeHeaders(), $body));
    }

    /** @return array{0: string, 1: string} [sid nuevo, csrf nuevo] */
    private function begin(): array
    {
        $this->boot([$this->upstreamOk(self::START_OK), $this->upstreamOk(self::TARGET_CONTEXT)]);
        $response = $this->start($this->adminSession());
        self::assertSame(200, $response->getStatusCode());

        return [$this->cookieId($response), $this->json($response)['csrf_token']];
    }

    public function testStartRequiresCsrfAndRealTmwe(): void
    {
        $this->boot();
        $sid = $this->adminSession();
        $noCsrf = $this->send($this->request('POST', '/bff/impersonation/user', $sid, ['Origin' => self::ORIGIN, 'Content-Type' => 'application/json'], '{"user_id":900,"reason":"Revisar la factura"}'));
        self::assertSame('csrf_invalid', $this->json($noCsrf)['code']);

        $client = $this->loginSession(null, ['user' => ['is_tmwe' => false], 'capabilities' => []]);
        self::assertSame('not_tmwe', $this->json($this->start($client))['code']);
        self::assertCount(0, $this->history, 'no consulta al backend');
    }

    public function testStartValidatesUserAndReasonBeforeCallingTheBackend(): void
    {
        $this->boot();
        $sid = $this->adminSession();
        self::assertSame('invalid_user', $this->json($this->start($sid, '{"user_id":"9; DROP","reason":"Revisar la factura"}'))['code']);
        self::assertSame('reason_invalid', $this->json($this->start($sid, '{"user_id":900,"reason":"corto"}'))['code']);
        self::assertSame('reason_invalid', $this->json($this->start($sid, '{"user_id":900,"reason":"' . str_repeat('x', 501) . '"}'))['code']);
        self::assertCount(0, $this->history);
    }

    public function testEligibleListsUsersOfThePartner(): void
    {
        $this->boot([$this->upstreamOk(self::USERS)]);
        $response = $this->send($this->request('GET', '/bff/impersonation/user/eligible?anagrafica_id=9069&q=an', $this->adminSession()));

        self::assertSame(200, $response->getStatusCode());
        self::assertSame(900, $this->json($response)['users'][0]['id']);
        $uri = (string) $this->history[0]['request']->getUri();
        self::assertStringContainsString('action=api_user_impersonate', $uri);
        self::assertStringContainsString('anagrafica_id=9069', $uri);
        self::assertSame('Bearer access-1', $this->history[0]['request']->getHeaderLine('Authorization'));
    }

    public function testCustomersListsTheClientsOfThePartner(): void
    {
        $this->boot([$this->upstreamOk('{"success":true,"data":{"customers":[{"id":95,"name":"Cli95","legal_name":"Cliente 95 SRL","users":3}]}}')]);
        $response = $this->send($this->request('GET', '/bff/impersonation/user/customers?partner_id=9069&q=cli', $this->adminSession()));

        self::assertSame(200, $response->getStatusCode());
        self::assertSame(95, $this->json($response)['customers'][0]['id']);
        $uri = (string) $this->history[0]['request']->getUri();
        self::assertStringContainsString('action=api_user_impersonate', $uri);
        self::assertStringContainsString('customers_of=9069', $uri);
        self::assertSame('Bearer access-1', $this->history[0]['request']->getHeaderLine('Authorization'));
    }

    public function testCustomersRejectsInvalidPartnersWithoutCallingTheApi(): void
    {
        $this->boot([$this->upstreamOk('{"success":true,"data":{"customers":[]}}')]);
        $sid = $this->adminSession();
        foreach (['', '?partner_id=0', '?partner_id=1', '?partner_id=9x', '?partner_id=-3'] as $qs) {
            self::assertSame(422, $this->send($this->request('GET', '/bff/impersonation/user/customers' . $qs, $sid))->getStatusCode(), $qs);
        }
        self::assertCount(0, $this->history);
    }

    public function testCustomersNeedsRealTmwe(): void
    {
        $this->boot();
        $client = $this->loginSession(null, ['user' => ['is_tmwe' => false], 'capabilities' => []]);
        self::assertSame('not_tmwe', $this->json($this->send($this->request('GET', '/bff/impersonation/user/customers?partner_id=9069', $client)))['code']);
        self::assertCount(0, $this->history, 'no consulta al backend');
    }

    public function testEligibleAcceptsTmweAnagraficaButRejectsZeroAndNonNumeric(): void
    {
        $this->boot([$this->upstreamOk(self::USERS)]);
        $sid = $this->adminSession();
        self::assertSame(422, $this->send($this->request('GET', '/bff/impersonation/user/eligible?anagrafica_id=0', $sid))->getStatusCode());
        self::assertSame(422, $this->send($this->request('GET', '/bff/impersonation/user/eligible?anagrafica_id=9x', $sid))->getStatusCode());
        self::assertSame(200, $this->send($this->request('GET', '/bff/impersonation/user/eligible?anagrafica_id=1', $sid))->getStatusCode(), 'el personal de TMWE también se puede suplantar');
        self::assertStringContainsString('anagrafica_id=1', (string) $this->history[0]['request']->getUri());
    }

    public function testImpersonatingTmweStaffClosesPartnerSwitchAndNeverSendsThePartnerHeader(): void
    {
        $this->boot([
            $this->upstreamOk(self::START_OK),
            $this->upstreamOk('{"user":{"username":"sara","name":"Sara","idanagfrc":1},"capabilities":["tmwe","clients"]}'),
            $this->upstreamOk('{"ok":true}'),
        ]);
        $response = $this->start($this->adminSession());
        self::assertSame(200, $response->getStatusCode());
        $sid = $this->cookieId($response);
        $csrf = $this->json($response)['csrf_token'];
        self::assertTrue($this->json($response)['user']['is_tmwe'], 'el suplantado es personal TMWE');

        $list = $this->send($this->request('GET', '/bff/impersonation', $sid));
        self::assertSame(409, $list->getStatusCode());
        self::assertSame('user_impersonation_active', $this->json($list)['code']);
        $switch = $this->send($this->request('POST', '/bff/impersonation', $sid, ['X-CSRF-Token' => $csrf] + $this->unsafeHeaders(), '{"partner_id":9069}'));
        self::assertSame('user_impersonation_active', $this->json($switch)['code']);

        $this->send($this->request('GET', '/bff/v1/things/7', $sid));
        $last = $this->history[array_key_last($this->history)]['request'];
        self::assertSame('', $last->getHeaderLine('X-Impersonate-Partner-Id'));
        self::assertSame('Bearer target-token', $last->getHeaderLine('Authorization'));
    }

    public function testStartSwapsIdentityAndRotatesSessionAndCsrf(): void
    {
        $this->boot([$this->upstreamOk(self::START_OK), $this->upstreamOk(self::TARGET_CONTEXT)]);
        $old = $this->adminSession();
        $response = $this->start($old);
        $body = $this->json($response);

        self::assertSame(200, $response->getStatusCode());
        $new = $this->cookieId($response);
        self::assertNotSame($old, $new, 'cambia el identificador de sesión');
        self::assertNull($this->store->load($old), 'el identificador anterior deja de valer');
        self::assertNotSame('csrf-token', $body['csrf_token']);
        self::assertSame('ana', $body['user']['username']);
        self::assertSame(['clients'], $body['capabilities']);
        self::assertSame('Jose Admin', $body['user_impersonation']['actor']['name']);
        self::assertSame(900, $body['user_impersonation']['target']['id']);
        self::assertSame('POST', $this->history[0]['request']->getMethod());
        self::assertSame('Bearer access-1', $this->history[0]['request']->getHeaderLine('Authorization'));
        self::assertSame('Bearer target-token', $this->history[1]['request']->getHeaderLine('Authorization'), 'el perfil se carga con el token del suplantado');
        $payload = json_decode((string) $this->history[0]['request']->getBody(), true);
        self::assertSame(['user_id' => 900, 'reason' => 'Revisar la factura de octubre'], $payload);

        $stored = $this->stored($new);
        self::assertSame('target-token', $this->accessOf($stored['tokens']));
        self::assertSame('', $this->vault->open($stored['tokens'])->refreshToken ?? null, 'sin refresh token');
        self::assertSame('access-1', $this->accessOf($stored['user_impersonation']['actor_tokens']));
    }

    public function testProxiedRequestsUseTheTargetTokenAndNeverThePartnerHeader(): void
    {
        [$sid] = $this->begin();
        $this->upstream->append($this->upstreamOk('{"ok":true}'));
        $this->send($this->request('GET', '/bff/v1/things/7', $sid));

        $request = $this->history[2]['request'];
        self::assertSame('Bearer target-token', $request->getHeaderLine('Authorization'));
        self::assertSame('', $request->getHeaderLine('X-Impersonate-Partner-Id'));
    }

    public function testSessionInfoReportsTheImpersonation(): void
    {
        [$sid] = $this->begin();
        $info = $this->json($this->send($this->request('GET', '/bff/auth/session', $sid)));

        self::assertSame('Ana Cliente', $info['user_impersonation']['target']['name']);
        self::assertSame('jose', $info['user_impersonation']['actor']['username']);
        self::assertGreaterThan(time(), $info['user_impersonation']['expires_at']);
    }

    public function testNoNestedImpersonationAndPartnerSwitchIsClosed(): void
    {
        [$sid, $csrf] = $this->begin();
        $again = $this->send($this->request('POST', '/bff/impersonation/user', $sid, ['X-CSRF-Token' => $csrf] + $this->unsafeHeaders(), '{"user_id":901,"reason":"Revisar la factura"}'));
        self::assertSame(409, $again->getStatusCode());
        self::assertSame('already_impersonating', $this->json($again)['code']);

        $partner = $this->send($this->request('POST', '/bff/impersonation', $sid, ['X-CSRF-Token' => $csrf] + $this->unsafeHeaders(), '{"partner_id":9069}'));
        self::assertSame('not_tmwe', $this->json($partner)['code']);
    }

    public function testEndReturnsToTheRealAdmin(): void
    {
        [$sid, $csrf] = $this->begin();
        $this->upstream->append($this->upstreamOk('{"success":true,"data":{"ended":true}}'), $this->upstreamOk('{}'));
        $response = $this->send($this->request('DELETE', '/bff/impersonation/user', $sid, ['X-CSRF-Token' => $csrf] + $this->unsafeHeaders()));
        $body = $this->json($response);

        self::assertSame(200, $response->getStatusCode());
        self::assertNull($body['user_impersonation']);
        self::assertSame('jose', $body['user']['username']);
        self::assertSame(['tmwe', 'clients'], $body['capabilities']);
        self::assertSame('DELETE', $this->history[2]['request']->getMethod());
        self::assertSame('Bearer target-token', $this->history[2]['request']->getHeaderLine('Authorization'));

        $newSid = $this->cookieId($response);
        self::assertNotSame($sid, $newSid);
        $stored = $this->stored($newSid);
        self::assertSame('access-1', $this->accessOf($stored['tokens']), 'vuelven los tokens del administrador real');
        self::assertArrayNotHasKey('user_impersonation', $stored);
    }

    public function testEndWithoutImpersonationIsConflict(): void
    {
        $this->boot();
        $response = $this->send($this->request('DELETE', '/bff/impersonation/user', $this->adminSession(), $this->unsafeHeaders()));

        self::assertSame(409, $response->getStatusCode());
        self::assertSame('not_impersonating', $this->json($response)['code']);
    }

    public function testBackendRejectionChangesNothingAndDoesNotLeakTheReason(): void
    {
        $this->boot([new UpstreamResponse(403, [], '{"success":false,"error":{"code":"IMPERSONATION_DENIED","message":"x"}}')]);
        $sid = $this->adminSession();
        $response = $this->start($sid);

        self::assertSame(403, $response->getStatusCode());
        self::assertSame('impersonation_not_allowed', $this->json($response)['code']);
        self::assertSame('access-1', $this->accessOf($this->stored($sid)['tokens']));
        self::assertArrayNotHasKey('user_impersonation', $this->stored($sid));
    }

    public function testDisabledBackendLooksUnavailable(): void
    {
        $this->boot([new UpstreamResponse(404, [], '{"success":false}')]);

        self::assertSame('user_impersonation_unavailable', $this->json($this->start($this->adminSession()))['code']);
    }

    public function testFailureLoadingTheProfileEndsTheOpenedSessionAndKeepsTheAdmin(): void
    {
        $this->boot([$this->upstreamOk(self::START_OK), new UpstreamResponse(500, [], '{}'), $this->upstreamOk('{}')]);
        $sid = $this->adminSession();
        $response = $this->start($sid);

        self::assertSame(502, $response->getStatusCode());
        self::assertSame('DELETE', $this->history[2]['request']->getMethod(), 'se cierra la sesión recién abierta');
        self::assertSame('Bearer target-token', $this->history[2]['request']->getHeaderLine('Authorization'));
        self::assertSame('access-1', $this->accessOf($this->stored($sid)['tokens']));
    }

    public function testExpiredTargetTokenReturnsToTheAdminInsteadOfClosingTheSession(): void
    {
        [$sid] = $this->begin();
        $data = $this->stored($sid);
        $data['tokens'] = $this->vault->seal(new TokenSet('target-token', '', time() - 5));
        $this->store->save($sid, $data, 1800);

        $response = $this->send($this->request('GET', '/bff/v1/things/7', $sid));
        self::assertSame(409, $response->getStatusCode());
        self::assertSame('impersonation_expired', $this->json($response)['code']);

        $newSid = $this->cookieId($response);
        $info = $this->json($this->send($this->request('GET', '/bff/auth/session', $newSid)));
        self::assertTrue($info['authenticated']);
        self::assertNull($info['user_impersonation']);
        self::assertSame('jose', $info['user']['username']);
    }

    public function testRevokedByTheBackendReturnsToTheAdmin(): void
    {
        [$sid] = $this->begin();
        $this->upstream->append(
            new UpstreamResponse(401, ['Content-Type' => 'application/json'], '{"success":false,"error":{"code":"IMPERSONATION_REVOKED"}}'),
            new UpstreamResponse(401, [], '{}'), // la sonda de token también lo rechaza
        );
        $response = $this->send($this->request('GET', '/bff/v1/things/7', $sid));

        self::assertSame(409, $response->getStatusCode());
        self::assertSame('impersonation_revoked', $this->json($response)['code']);
        $stored = $this->stored($this->cookieId($response));
        self::assertSame('access-1', $this->accessOf($stored['tokens']));
    }

    public function testSessionInfoAfterExpiryAlreadyShowsTheRealAdmin(): void
    {
        [$sid] = $this->begin();
        $data = $this->stored($sid);
        $data['user_impersonation']['expires_at'] = time() - 1;
        $this->store->save($sid, $data, 1800);

        $response = $this->send($this->request('GET', '/bff/auth/session', $sid));
        $info = $this->json($response);
        self::assertNull($info['user_impersonation']);
        self::assertSame('jose', $info['user']['username']);
        self::assertNotSame($sid, $this->cookieId($response));
    }

    public function testLogoutDuringImpersonationRevokesBothTokens(): void
    {
        [$sid, $csrf] = $this->begin();
        $this->upstream->append($this->upstreamOk('{}'), $this->upstreamOk('{}'), $this->upstreamOk('{}'), $this->upstreamOk('{}'));
        $response = $this->send($this->request('POST', '/bff/auth/logout', $sid, ['X-CSRF-Token' => $csrf] + $this->unsafeHeaders()));

        self::assertSame(204, $response->getStatusCode());
        $revoked = [];
        foreach (array_slice($this->history, 2) as $h) {
            parse_str((string) $h['request']->getBody(), $form);
            $revoked[] = $form['token'] ?? null;
        }
        self::assertContains('target-token', $revoked);
        self::assertContains('access-1', $revoked);
    }

    // ---- Entrada a FindAir con ticket (plan §9) ------------------------------------------------------------

    private const CLIENTS = '{"success":true,"data":{"clients":[{"id":40,"name":"FindAir Care4Cargo","origin":"https://care4cargo.findair.net"}]}}';
    private const TICKET_OK = '{"success":true,"data":{"ticket":"TICKET-SECRETO","expires_in":60,"entry_url":"https://care4cargo.findair.net/?action=impersonate","client":{"id":40,"name":"FindAir Care4Cargo"},"target":{"id":900,"name":"Ana Cliente","anagrafica_id":7794,"partner_name":"Care 4 Cargo GmbH"}}}';

    private function ticket(string $sid, string $body = '{"user_id":900,"client_id":40,"reason":"Revisar la reserva del cliente"}'): \Psr\Http\Message\ResponseInterface
    {
        return $this->send($this->request('POST', '/bff/impersonation/user/findair', $sid, $this->unsafeHeaders(), $body));
    }

    public function testFindairClientsListsTheEligibleClients(): void
    {
        $this->boot([$this->upstreamOk(self::CLIENTS)]);
        $response = $this->send($this->request('GET', '/bff/impersonation/user/findair-clients?user_id=900', $this->adminSession()));

        self::assertSame(200, $response->getStatusCode());
        self::assertSame([['id' => 40, 'name' => 'FindAir Care4Cargo', 'origin' => 'https://care4cargo.findair.net']], $this->json($response)['clients']);
        $uri = (string) $this->history[0]['request']->getUri();
        self::assertStringContainsString('action=api_user_impersonate_ticket', $uri);
        self::assertStringContainsString('user_id=900', $uri);
        self::assertSame('Bearer access-1', $this->history[0]['request']->getHeaderLine('Authorization'));
    }

    public function testFindairClientsValidatesTheUserAndNeedsRealTmwe(): void
    {
        $this->boot();
        $sid = $this->adminSession();
        self::assertSame(422, $this->send($this->request('GET', '/bff/impersonation/user/findair-clients?user_id=0', $sid))->getStatusCode());
        self::assertSame(422, $this->send($this->request('GET', '/bff/impersonation/user/findair-clients?user_id=9x', $sid))->getStatusCode());
        $client = $this->loginSession(null, ['user' => ['is_tmwe' => false], 'capabilities' => []]);
        self::assertSame('not_tmwe', $this->json($this->send($this->request('GET', '/bff/impersonation/user/findair-clients?user_id=900', $client)))['code']);
        self::assertCount(0, $this->history, 'no consulta al backend');
    }

    public function testFindairTicketRequiresCsrfAndRealTmwe(): void
    {
        $this->boot();
        $sid = $this->adminSession();
        $noCsrf = $this->send($this->request('POST', '/bff/impersonation/user/findair', $sid, ['Origin' => self::ORIGIN, 'Content-Type' => 'application/json'], '{"user_id":900,"client_id":40,"reason":"Revisar la reserva"}'));
        self::assertSame('csrf_invalid', $this->json($noCsrf)['code']);
        $client = $this->loginSession(null, ['user' => ['is_tmwe' => false], 'capabilities' => []]);
        self::assertSame('not_tmwe', $this->json($this->ticket($client))['code']);
        self::assertCount(0, $this->history);
    }

    public function testFindairTicketValidatesInputBeforeCallingTheBackend(): void
    {
        $this->boot();
        $sid = $this->adminSession();
        self::assertSame('invalid_user', $this->json($this->ticket($sid, '{"user_id":"9; DROP","client_id":40,"reason":"Revisar la reserva"}'))['code']);
        self::assertSame('invalid_client', $this->json($this->ticket($sid, '{"user_id":900,"client_id":"x","reason":"Revisar la reserva"}'))['code']);
        self::assertSame('invalid_client', $this->json($this->ticket($sid, '{"user_id":900,"reason":"Revisar la reserva"}'))['code']);
        self::assertSame('reason_invalid', $this->json($this->ticket($sid, '{"user_id":900,"client_id":40,"reason":"corto"}'))['code']);
        self::assertCount(0, $this->history);
    }

    public function testFindairTicketReturnsTheTicketAndKeepsTheAdminSession(): void
    {
        $this->boot([$this->upstreamOk(self::TICKET_OK)]);
        $sid = $this->adminSession();
        $response = $this->ticket($sid);
        $body = $this->json($response);

        self::assertSame(200, $response->getStatusCode());
        self::assertSame('TICKET-SECRETO', $body['ticket']);
        self::assertSame('https://care4cargo.findair.net/?action=impersonate', $body['entry_url']);
        self::assertSame(60, $body['expires_in']);
        self::assertSame('Ana Cliente', $body['target']['name']);
        self::assertSame('no-store', $response->getHeaderLine('Cache-Control'));
        $payload = json_decode((string) $this->history[0]['request']->getBody(), true);
        self::assertSame(['user_id' => 900, 'client_id' => 40, 'reason' => 'Revisar la reserva del cliente'], $payload);
        self::assertSame('POST', $this->history[0]['request']->getMethod());
        self::assertStringContainsString('action=api_user_impersonate_ticket', (string) $this->history[0]['request']->getUri());

        // El administrador sigue siendo él: misma sesion, mismos tokens, sin suplantacion ni ticket guardado.
        self::assertSame('', (string) ($response->getHeaderLine('Set-Cookie')), 'no rota la sesion');
        $stored = $this->stored($sid);
        self::assertArrayNotHasKey('user_impersonation', $stored);
        self::assertSame('access-1', $this->accessOf($stored['tokens']));
        self::assertStringNotContainsString('TICKET-SECRETO', json_encode($stored, JSON_THROW_ON_ERROR), 'el ticket no se guarda en sesion');
    }

    public function testFindairTicketRejectionsDoNotLeakTheReasonOrTheTicket(): void
    {
        $sid = null;
        foreach ([[403, 403, 'impersonation_not_allowed'], [404, 404, 'user_impersonation_unavailable'], [429, 429, 'rate_limited'], [422, 422, 'reason_invalid'], [500, 502, 'upstream_error']] as [$upstream, $status, $code]) {
            $this->boot([$this->upstreamOk('{"success":false,"error":{"code":"IMPERSONATION_DENIED","message":"client_not_eligible"}}', $upstream)]);
            $sid = $this->adminSession();
            $response = $this->ticket($sid);
            self::assertSame($status, $response->getStatusCode(), (string) $upstream);
            self::assertSame($code, $this->json($response)['code'], (string) $upstream);
            self::assertStringNotContainsString('client_not_eligible', (string) $response->getBody());
        }
    }

    public function testFindairTicketRejectsAnInsecureEntryUrlOrAMissingTicket(): void
    {
        foreach (['{"success":true,"data":{"ticket":"T","entry_url":"http://x.findair.net/?action=impersonate"}}', '{"success":true,"data":{"entry_url":"https://x.findair.net/"}}', '{"success":true,"data":{}}'] as $upstream) {
            $this->boot([$this->upstreamOk($upstream)]);
            $response = $this->ticket($this->adminSession());
            self::assertSame(502, $response->getStatusCode());
            self::assertStringNotContainsString('"ticket"', (string) $response->getBody());
        }
    }

    public function testFindairEntryIsClosedDuringAUserImpersonation(): void
    {
        [$sid, $csrf] = $this->begin();
        $response = $this->send($this->request('POST', '/bff/impersonation/user/findair', $sid, ['X-CSRF-Token' => $csrf] + $this->unsafeHeaders(), '{"user_id":901,"client_id":40,"reason":"Revisar la reserva"}'));
        self::assertSame(409, $response->getStatusCode());
        self::assertSame('already_impersonating', $this->json($response)['code']);
        $list = $this->send($this->request('GET', '/bff/impersonation/user/findair-clients?user_id=901', $sid));
        self::assertSame('already_impersonating', $this->json($list)['code']);
    }
}
