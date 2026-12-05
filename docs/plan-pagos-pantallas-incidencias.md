# Plan: pantallas de incidencias de cobro (reservas, disputas y reembolsos)

> **Estado:** borrador · **Última modificación:** 2026-12-05

Hoy el personal no puede ver en el ERP una reserva cobrada que quedó a medias ni una disputa bancaria, y no puede pedir un
reembolso (la pantalla actual solo aprueba o rechaza). Basado en la lectura de `tmwe_api` (rama `sandbox`, `933ed3392`) y de este
repositorio (`86b0f5e`).

## Qué hay y qué falta

| Necesidad | API | ERP |
|---|---|---|
| Pedir un reembolso | `POST api_pay_refunds` existe | falta el botón y el diálogo |
| Elegir el cobro a reembolsar | `GET api_pay_payments` lista los cobros del partner, de todo tipo | no hay listado; la respuesta no trae el cliente |
| Reembolsos de un cobro | solo `awaiting_approval`, por id o cuotas a revisar | falta |
| Reservas atascadas | solo el estado para su cliente (`api_booking_checkout`) | falta todo |
| Disputas | no hay endpoint | falta todo |

## Fases

### Fase 1 — Cobros y solicitud de reembolso

**Hecha el 2026-12-05** (en `sandbox`; sin probar en navegador ni contra el API desplegado).

**API** (`api_pay_payments`, `api_pay_refunds`):
- Añadir al cobro del personal `customer_id`, nombre del cliente y, si es una reserva, el envío. La respuesta del cliente final no cambia.
- Filtro `purpose` en el listado.
- `GET api_pay_refunds?payment_id=pay_…`: reembolsos de un cobro, acotados al partner del token.

**ERP:**
- Página «Cobros con tarjeta» (`/payments/online`): fecha, cliente, tipo, importe, reembolsado, estado; filtros por estado y tipo.
- Detalle con sus reembolsos y botón «Reembolsar»: importe (máximo, lo no reembolsado ni pendiente), motivo, confirmación.
- Una `idempotency_key` por intento. El 202 se muestra como «pendiente de que lo apruebe otra persona», con enlace a la pantalla actual.
- Permisos: ver con `payment_gateways:read`, pedir con `:write`. Aprobar sigue igual.
- El diálogo indica que se emitirá nota de crédito (fase 1 bis); hasta que esté, avisa de que debe hacerla contabilidad.

### Fase 2 — Reservas por revisar

**API** (nuevo `api_booking_checkout_review`, solo personal):
- `GET`: checkouts del partner en `failed_pending_staff`, `booked_invoice_pending`, y `paid` o `booked` sin avanzar más de 1 h; con
  cliente, importe, estado, error, envío, factura y práctica CRM. Nunca `booking_json` entero.
- Primera versión **solo lectura**: no reintenta reservas. Reintentar una reserva a ciegas puede duplicarla con el transportista.

**ERP:** página «Reservas pagadas por revisar», con enlaces a envío, factura, práctica y cobro (para reembolsar, fase 1).

### Fase 3 — Disputas

**API** (nuevo `api_pay_disputes`, solo lectura): disputas del partner (por el `partner_id` del cobro), abiertas primero por `due_by`;
estado, motivo, importe, plazo, cobro y cliente.

**ERP:** página «Disputas» con el plazo destacado. La respuesta y las pruebas se envían desde el panel de Stripe.

### Fase 4 — Acciones sobre reservas (requiere decisiones)

Marcar como resuelta (con nota y autor) y reintentar **solo la factura**. Necesita servicio nuevo con bloqueo y auditoría.

## Común a todas

- El partner sale del token; lo ajeno responde 404. El cliente final recibe 403.
- Rutas nuevas en el BFF (`bff/config/routes.bff.yaml`) y servicio en `web/packages/platform/payment_gateways/services`.
- Textos en los 5 idiomas, fechas e importes con formato local, `check:i18n`.
- Tests: aislamiento por partner y permisos en el API; modelo y servicio con vitest en el ERP.
- Documentar los endpoints en `contrato-con-api.md` y en `docs/06-api/pasarelas_pago/` del API.
- Sin migraciones en las fases 1 a 3 (la 1 bis puede necesitar una) (todas las columnas necesarias están en `pay_payment`, `pay_refund`, `pay_dispute` y `booking_checkout`; confirmar al implementar). Índices solo si las consultas lo piden.
- Orden de despliegue: API, BFF, SPA. El ERP de producción se compila y se sube a mano.

## Decisiones (2026-12-05)

1. Cada partner ve solo sus cobros, reservas y disputas.
2. Las pantallas van en el menú «Pagos», y allí se lleva Reembolsos.
3. Cada partner debe tener su propia cuenta de Stripe. El respaldo a la cuenta de TMWE se quita en el API (fase 0).
4. Al reembolsar se emite nota de crédito (fase 1 bis).

## Fase 0 — Una cuenta por partner (API)

Hecha en `sandbox` de `tmwe_api`, pendiente de despliegue. Sin migración.

## Fase 1 bis — Nota de crédito del reembolso (API)

**Escrita el 2026-12-05** (job `payment_gateways`; migración `20261205_pay_refund_credit_note.sql`, sin aplicar). Detalle en `docs/05-operacion/pasarelas_pago/` del API.

- Cuando un reembolso de un cobro con factura queda confirmado, se emite la nota de crédito con `Credit_Note_Service`, una sola vez por reembolso.
- Reembolso total: abono de todas las líneas. Parcial: importe repartido con el IVA de la factura original.
- Si no se puede emitir (partner con facturación en el sistema antiguo, ejercicio cerrado, varios tipos de IVA en un parcial): práctica CRM para el personal, sin deshacer el reembolso.
- Cubre también los reembolsos hechos en el panel de Stripe.
- Requiere guardar qué nota corresponde a cada reembolso: probable migración.
- Emisión **automática** (decidido el 2026-12-05). Disputa perdida: aparte, con contabilidad.

## Fuera de alcance

Envío de pruebas de disputa desde el ERP, reintento de reservas con el transportista y reembolso automático al anular.
