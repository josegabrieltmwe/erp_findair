<?php

declare(strict_types=1);

namespace Findair\Bff\Tests;

use Findair\Bff\Proxy\RouteManifest;
use PHPUnit\Framework\TestCase;

/**
 * Las plantillas del motor moderno (communication_template) que edita /email-templates tienen que estar en la
 * lista blanca: sin ellas el BFF responde 404 route_not_found y la pantalla muestra «Request failed».
 * El generador (bin/gen-spa-manifest.php) las pierde si el backend que se le indica no las declara.
 */
final class MessageTemplatesRoutesTest extends TestCase
{
    public function testListReadCreateAndUpdateAreExposedWithoutDelete(): void
    {
        $manifest = RouteManifest::fromFile(__DIR__ . '/../config/routes.bff.yaml');

        foreach (['GET', 'POST', 'PUT'] as $method) {
            $hit = $manifest->match($method, '/api_message_templates_web');
            self::assertNotNull($hit, "{$method} /api_message_templates_web debe estar en el manifiesto");
            self::assertSame('api_message_templates_web', $hit['route']->action);
        }
        self::assertNull($manifest->match('DELETE', '/api_message_templates_web'), 'la SPA no borra plantillas');
        self::assertTrue($manifest->pathExists('/api_message_templates_web'));
    }
}
