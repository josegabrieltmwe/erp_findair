# Plan: envío masivo de las AWB ya generadas a un cliente

> **Estado:** ejecutado · **Última modificación:** 2026-12-10

Origen: pedido directo — el operador no debe entrar expedición por expedición para enviar las etiquetas de courier (AWB) ya generadas de un cliente. Debe poder elegir destinatarios una sola vez para todo el lote, con dos decisiones independientes:

- **Agrupación:** un correo por expedición, o un único correo con todas las etiquetas adjuntas.
- **Formato:** PDF o imagen.

Referencia en el contrato API↔ERP: [contrato-con-api.md](contrato-con-api.md) §AE, P161.

## 1. Lo que ya existía (reutilizado)

| Pieza | Dónde | Papel en este plan |
|---|---|---|
| Envío de correo con adjuntos (PDF o imagen) | `tmwe_api/service/email/Outbound_Mail_Service.php` + `Email_Attachment_Builder.php` | Sin cambios: ya soportaba cualquier mime, async, nunca lanza |
| Envío de una etiqueta por correo (caso base) | `tmwe_api/service/notification/Courier_Label_Email_Service::share()` | Extendido con `$format`; reutilizado tal cual para `grouping=per_shipment` |
| Adjunto combinado en PDF | `tmwe_api/service/label/Label_File_Service::fetch_combined_pdf()` | Sin cambios |
| Adjunto combinado en imagen (ZIP) | `tmwe_api/service/label/Label_File_Service::fetch_combined_zip()` | Existía solo para la descarga directa; ahora también conectado al correo |
| Selección múltiple + menú de acciones del listado | `ShipmentListPage.vue`, `shipmentBulkActionsFor`, `useBulkRun` | Sin cambios de fondo; nueva acción `send_label_email` |
| Diálogo de acción por lote con datos extra antes de ejecutar | `BulkAddSupplementDialog.vue` | Plantilla para `SendAwbEmailDialog.vue` |
| Autorización todo-o-nada por lote | `Shipment_Bulk_Controller` (`api_shipment_bulk`, P119) | Mismo patrón copiado al nuevo controlador (no se reutilizó la clase: es un flujo async de correo, no transaccional) |
| Sugerencia de destinatarios (contactos del cliente) | `api_courier_label_share_recipients` | Sin cambios |

## 2. Lo construido

### Backend (`tmwe_api`)

- `Courier_Label_Attachment_Resolver::resolve_courier_label(int $shipment_id, string $format = 'pdf')`: antes solo devolvía el PDF combinado; ahora con `$format='image'` devuelve el ZIP de `fetch_combined_zip()` (una expedición de un solo bulto también produce un ZIP, a propósito, para no bifurcar la forma del adjunto).
- `Courier_Label_Email_Service::share()` acepta `$format` (se propaga solo cuando `$doc_type=courier_label`; la LDV interna sigue siendo siempre PDF).
- `Courier_Label_Email_Service::share_bulk(array $ids, array $recipients, string $cc, int $user_id, string $format, string $grouping)`, con dos modos:
  - `GROUP_PER_SHIPMENT` (por defecto): recorre cada id y llama a `share()` tal cual.
  - `GROUP_COMBINED`: resuelve el adjunto de cada expedición por separado (nombrado `Etichetta_<id>.pdf|zip`) y envía **un solo** `Mail_Message` con todos los adjuntos. Si una expedición no tiene etiqueta, se omite con motivo y el resto sigue.
- `Courier_Label_Email_Bulk_Controller` (`controller/api/courier/label/`), ruta `api_courier_label_email_bulk` (POST, OAuth):
  - Validación: `id[]` (1–200), `recipients[]` (≥1), `format` (`pdf`\|`image`), `grouping` (`per_shipment`\|`combined`); `combined` con más de 25 ids → 400 `COMBINED_TOO_LARGE`.
  - Autorización todo-o-nada: mismo patrón que `Shipment_Bulk_Controller` (`Spedizioni::is_access_allowed()` + `Shipment_Access_Service::can_access_shipment()` fila a fila). Un solo id ajeno rechaza el lote completo con 403 `ACCESS_DENIED`, sin enviar nada.
  - Respuesta `{success, applied[], skipped[{id, reason}]}` — mismo contrato que el resto de acciones por lote.
- Ruta registrada en `config/routes/api_courier.yml`.
- Tests: `tests/Unit/Controller/Api/CourierLabelEmailBulkControllerTest.php` (autorización todo-o-nada, validación antes de tocar datos, tope 200/25, propagación de `skipped`); manifiesto `tests/Endpoints/manifests/api_courier/api_courier_label_email_bulk.yml`.

### BFF (`erp_findair/bff`)

- `post.api_courier_label_email_bulk` en `routes.spa.yaml`, mismo patrón que `api_courier_label_email` (`limits.body: 1m`, `timeout: 30`).

### SPA (`erp_findair/web`, app `operations`)

- `ShipmentBulkActionId` gana `send_label_email` (`shipment-work-views.ts`), ofrecida en todas las colas igual que `delete`/`add_supplement` — el backend decide fila a fila si hay etiqueta que enviar.
- `SendAwbEmailDialog.vue` (modelado sobre `BulkAddSupplementDialog.vue`): destinatarios y CC con `RecipientPicker` (chips + entrada manual, sin un catálogo fijo porque el lote puede cruzar varios contactos), radio de formato (PDF/imagen, con el aviso de que imagen = ZIP cuando hay más de un bulto) y de agrupación (por expedición / combinado), con aviso en el propio diálogo si `combined` supera el tope de 25.
- `label_share.service.ts`: nuevo `labelShareService.sendBulk(ids, recipients, cc, format, grouping)`; `send()` (envío individual) también acepta `format` ahora.
- `ShipmentListPage.vue`: icono y wiring de `send_label_email` en `BULK_ACTION_META`/`runBulkAction` (abre el diálogo, igual que `add_supplement`), `onSendAwbEmailPicked()` entra al flujo estándar de `useBulkRun`.
- i18n: claves `listing.bulk.act.send_label_email`, `listing.bulk.send_label_email_*` y tres motivos nuevos de `skip_reason` (`NOT_FOUND`, `LABEL_UNAVAILABLE`, `ATTACHMENT_TOO_LARGE_OR_UNREADABLE`) en los 5 idiomas (`es`, `en`, `it`, `nl`, `de`).
- Tests: `shipmentBulkActions.spec.ts` actualizado (la nueva acción se ofrece en todas las colas).

## 3. Decisiones y riesgos ya resueltos en el diseño

- **`spedizioni.sendmail_d` no es la fuente del destinatario por defecto**: en envíos courier/express es un flag `S`/`N`, pero en cargo es un email literal — usarlo habría mandado correos a direcciones equivocadas o roto en cargo. El operador escribe el destinatario o elige del catálogo de contactos existente (`api_courier_label_share_recipients`, sin tocar).
- **Modo imagen con varios bultos**: no hay una sola imagen, sale un ZIP con una imagen por bulto. El diálogo lo deja explícito (`send_label_email_format_image_hint`) para que el operador no espere un único archivo de imagen.
- **Tope del modo combinado**: 25 expediciones por correo (`Courier_Label_Email_Bulk_Controller::MAX_COMBINED`), para no generar un correo con decenas de adjuntos que pueda rebotar en el proveedor SMTP. Por encima de ese número, 400 `COMBINED_TOO_LARGE` — el operador cambia a `per_shipment` o reduce la selección.
- **Expediciones sin AWB**: no bloquean el lote. Se omiten con motivo (`LABEL_UNAVAILABLE`) y se informan en el resumen final, igual que el resto de acciones por lote (`TRANSITION_NOT_ALLOWED`, `NOT_SUPPLIER_PICKUP`, etc.).

## 4. Pendiente

- Desplegar `tmwe_api` (sandbox → main) y probar en vivo con un cliente real (ver §AE del contrato).
- No cubierto por este plan (fuera de alcance, no pedido): generar las AWB que faltan (eso ya tiene su propio flujo, `full_shipment_label_generator`) ni decidir el valor de aduana (`dogana_imp`) de los envíos que lo necesitan — son pasos previos a tener algo que enviar, no parte del envío masivo.
