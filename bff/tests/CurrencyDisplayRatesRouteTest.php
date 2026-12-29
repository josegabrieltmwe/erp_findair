<?php

declare(strict_types=1);

namespace Findair\Bff\Tests;

use GuzzleHttp\Psr7\Response as UpstreamResponse;
use Symfony\Component\Yaml\Yaml;

/**
 * api_currency_display_rates (moneda de VISUALIZACION del ERP): GET de solo lectura, con Bearer del usuario y sin
 * parametros. Solo se reenvia la accion; lo que venga en la query no viaja, y no se acepta escribir.
 */
final class CurrencyDisplayRatesRouteTest extends AppTestCase
{
    // Escenario: el snapshot llega tal cual y solo viaja la accion (nada de la query del cliente).
    public function testGetForwardsSnapshotAndNoClientQuery(): void
    {
        $snapshot = '{"success":true,"data":{"base":"EUR","date":"2026-12-29","rates":[{"code":"EUR","rate":1,"decimals":2}]}}';
        $this->boot([new UpstreamResponse(200, ['Content-Type' => 'application/json'], $snapshot)]);
        $sid = $this->loginSession();
        $response = $this->send($this->request('GET', '/bff/v1/api_currency_display_rates?currency=USD&partner_id=9&action=evil', $sid));

        self::assertSame(200, $response->getStatusCode());
        self::assertSame('EUR', $this->json($response)['data']['base']);
        parse_str($this->history[0]['request']->getUri()->getQuery(), $query);
        self::assertSame(['action' => 'api_currency_display_rates'], $query);
    }

    // Escenario: no hay escritura: un POST a la ruta no sale hacia el API.
    public function testPostIsNotForwarded(): void
    {
        $this->boot([new UpstreamResponse(200, ['Content-Type' => 'application/json'], '{"success":true}')]);
        $sid = $this->loginSession();
        $response = $this->send($this->request('POST', '/bff/v1/api_currency_display_rates', $sid, $this->unsafeHeaders(), '{}'));

        self::assertGreaterThanOrEqual(400, $response->getStatusCode());
        self::assertCount(0, $this->history);
    }

    // Escenario: la ruta real de produccion (config/routes.bff.yaml, no la de pruebas) esta declarada, de solo lectura.
    public function testRealRouteIsDeclaredReadOnly(): void
    {
        $routes = Yaml::parseFile(__DIR__ . '/../config/routes.bff.yaml')['routes'];
        $found = array_values(array_filter($routes, static fn (array $r): bool => ($r['path'] ?? '') === '/api_currency_display_rates'));

        self::assertCount(1, $found);
        self::assertSame('GET', $found[0]['method']);
        self::assertSame('api_currency_display_rates', $found[0]['upstream']['action']);
        self::assertArrayNotHasKey('forward_query', $found[0]['upstream']);
    }
}
