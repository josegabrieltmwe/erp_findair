<?php

declare(strict_types=1);

namespace Findair\Bff\Tests;

use Findair\Bff\Proxy\RouteManifest;
use PHPUnit\Framework\TestCase;

/** Las pantallas de avisos de reserva de la ficha de anagrafica solo funcionan si el BFF deja pasar sus rutas. */
final class BookingMailRoutesTest extends TestCase
{
    public function testLasRutasDeAvisosDeReservaEstanEnLaListaBlanca(): void
    {
        $manifest = RouteManifest::fromFile(__DIR__ . '/../config/routes.bff.yaml');
        $expected = [
            '/api_anagrafica_contact_booking_mail' => ['GET', 'POST'],
            '/api_anagrafica_booking_mail' => ['GET', 'POST', 'PUT', 'DELETE'],
            '/api_anagrafica_comm_policy' => ['GET', 'PUT'],
        ];

        foreach ($expected as $path => $methods) {
            foreach ($methods as $method) {
                self::assertNotNull($manifest->match($method, $path), "{$method} {$path}");
            }
        }
        self::assertNull($manifest->match('DELETE', '/api_anagrafica_contact_booking_mail'));
    }
}
