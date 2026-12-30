# Colas de trabajo en «Hoy»

> **Estado:** en sandbox · **Última modificación:** 2026-12-30

Al pulsar una tarjeta de Inicio → «Hoy» con cola, esta se abre debajo (`/home?cola=<tarjeta>`) sin salir de la pantalla. «Abrir listado completo» lleva al listado de siempre.

- **Activación:** apagado salvo que el build del ERP lleve `VITE_HOME_QUEUES=1`. Solo personal TMWE sin suplantar a un partner. El API sigue autorizando cada acción.
- **Catálogo:** `web/apps/operations/src/modules/home/queue/queue_catalog.ts`. La consulta es la del listado de la tarjeta; las acciones son un subconjunto de las del listado (sin borrar ni suplementos).
- **Colas:** envíos (por controlar, con notas, dirección errónea, controlados sin salir, devoluciones, recogidas internas, a proveedor, AWB por enviar, con problemas, fallidas), recogidas por asignar y giacenze (por avisar, por instruir, más de 15 días).
- **Pendiente:** cargo, asistencia, mensajes y administración; saldo vencido por cliente; copiloto sobre la cola.
