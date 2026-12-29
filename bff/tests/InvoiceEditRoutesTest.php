<?php

declare(strict_types=1);

namespace Findair\Bff\Tests;

use Findair\Bff\Proxy\RouteManifest;
use PHPUnit\Framework\TestCase;

/**
 * Editar una factura emitida desde la SPA: cabecera (PATCH), lineas (CRUD), validacion de fecha y plazos.
 * Sin estas rutas el BFF responde 404 route_not_found (el PATCH del n.º alfanumerico ya fallaba por eso).
 * La factura de proveedor y la nota de credito tienen sus propias rutas.
 */
final class InvoiceEditRoutesTest extends TestCase
{
    /** @return array<string,array{0:string,1:string}> */
    public static function exposed(): array
    {
        return [
            'cabecera' => ['PATCH', 'api_invoices_crud'],
            'linea leer' => ['GET', 'api_invoice_details'],
            'linea crear' => ['POST', 'api_invoice_details'],
            'linea editar' => ['PUT', 'api_invoice_details'],
            'linea borrar' => ['DELETE', 'api_invoice_details'],
            'validar fecha' => ['POST', 'api_invoice_validate_date'],
            'plazos' => ['POST', 'api_payment_generate_schedule'],
            'convertir a euros' => ['POST', 'api_invoice_currency_convert'],
            'cuota manual crear' => ['POST', 'api_payments'],
            'cuota manual editar' => ['PUT', 'api_payments'],
            'cuota manual anular' => ['DELETE', 'api_payments'],
            'fichero de factura de proveedor leer' => ['GET', 'api_supplier_invoice_file'],
            'fichero de factura de proveedor subir' => ['POST', 'api_supplier_invoice_file'],
        ];
    }

    /** @dataProvider exposed */
    public function testRouteIsExposed(string $method, string $action): void
    {
        $manifest = RouteManifest::fromFile(__DIR__ . '/../config/routes.bff.yaml');
        $hit = $manifest->match($method, '/' . $action);
        self::assertNotNull($hit, "{$method} /{$action} debe estar en el manifiesto");
        self::assertSame($action, $hit['route']->action);
    }

    public function testInvoiceCannotBeDeletedThroughTheBff(): void
    {
        $manifest = RouteManifest::fromFile(__DIR__ . '/../config/routes.bff.yaml');
        self::assertNull($manifest->match('DELETE', '/api_invoices_crud'), 'las facturas no se borran: nota de credito');
    }
}
