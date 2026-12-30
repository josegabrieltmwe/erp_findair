# Colas de trabajo en «Hoy»

> **Estado:** en sandbox · **Última modificación:** 2026-12-30

Al pulsar una tarjeta de Inicio → «Hoy» con cola, esta se abre debajo (`/home?cola=<tarjeta>`) sin salir de la pantalla. «Abrir listado completo» lleva al listado de siempre.

- **Activación:** apagado salvo que el build del ERP lleve `VITE_HOME_QUEUES=1`. Solo personal TMWE sin suplantar a un partner. El API sigue autorizando cada acción.
- **Catálogo:** `web/apps/operations/src/modules/home/queue/queue_catalog.ts`. La consulta es la del listado de la tarjeta; las acciones son un subconjunto de las del listado (sin borrar ni suplementos).
- **Colas:** envíos (por controlar, con notas, dirección errónea, controlados sin salir, devoluciones, recogidas internas, a proveedor, AWB por enviar, con problemas, fallidas), recogidas por asignar y giacenze (por avisar, por instruir, más de 15 días).
- **Pendiente:** cargo, asistencia, mensajes y administración; saldo vencido por cliente; copiloto sobre la cola.

## Ampliación (2026-12-30)

- Colas de cargo, asistencia, mensajes y cobros. En cobros la tarjeta cuenta clientes y la cola lista cuotas vencidas.
- Aviso de saldo vencido por cliente en envíos y cargo (`api_payment_overdue_balance`, por lote, solo con permiso de cobros).
- Lo atrasado (`contrnopart`, casos abiertos, clientes con saldo vencido; marca `backlog` del catálogo) no suma en el total del grupo. Cambiar de grupo cierra la cola.
- Copiloto: recibe la cola abierta y las filas marcadas; `openQueue` y `selectQueueRows` solo abren y marcan. Las escrituras siguen siendo propuestas.
- Todo detrás de `VITE_HOME_QUEUES=1` (compilar sin él apaga las colas) y solo para personal de TMWE sin suplantar.
