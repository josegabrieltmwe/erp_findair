# Cockpit, fase 0: contadores, tiempos y reserva de recogidas

> **Estado:** vigente · **Última modificación:** 2027-01-01

## Contadores contra listas (sandbox, 2027-01-01)

Comprobadas las 45 colas que listan registros. «Por facturar» y «Facturas de proveedor» no tienen contador ni lista propia.

- En las 44 colas con contador, el número coincide con el total que enseña su lista.
- «Entregadas» no tiene contador a propósito: la lista tiene 217.860 filas.

## Tiempos de apertura de una cola

Desde que se pide la cola hasta la última petición del BFF, en una sola pasada y con un solo usuario. Son orientativos:
la cola de envíos lanza además peticiones de saldo de cliente que alargan la cifra.

| Colas | Tiempo |
|---|---|
| Giacenze, asistencia, cobros | 0,3 – 1,4 s |
| Cargo | 0,7 – 4,4 s |
| Envíos y recogidas | 0,6 – 6,2 s |
| «Entradas hoy» | 8,6 – 9,5 s |
| «Logística» (vacía) | 8 s |
| «Entregadas» | 12 – 13 s |

## Copiloto

«Abre la cola de cotizaciones de cargo KO» desde `/cockpit` abre `?area=cargo&cola=qtko`.

## `create_prese` frente a la reserva de josemaster: no equivale

Comparación por lectura de código; no se lanzó ninguna reserva.

- En «Por reservar», `create_prese` crea la etiqueta y después reserva la recogida. Excluye las filas que ya tienen AWB.
- El cockpit de josemaster solo reserva la recogida (`reserve_pickup`) y exige que la fila tenga AWB.
- Solo comparten la rutina de reserva, y solo para FedEx, UPS y DHL.

Lo que falta en el cockpit del ERP: una acción por lote «reservar recogida» para filas con AWB. No está hecha.

## Riesgos encontrados en el código (sin corregir ni reproducidos)

1. `reserve_pickup` no comprueba si ya hay recogida reservada ni si hay AWB; solo filtra la pantalla.
2. `LABEL_OUTCOME_UNKNOWN` (la etiqueta puede existir en el courier) se trata como error reintentable: riesgo de doble pedido.
3. Las exclusiones «sin recogida del proveedor» y «recogida no nueva» leen campos que el listado devuelve anidados en
   `pickup`, así que parece que no actúan.
4. MyTNT: la etiqueta incluye la recogida, pero el envío sigue en «Por reservar».
5. Fuera de producción la recogida es simulada (código `SIM…`) y se guarda como confirmada; la pantalla no lo dice.
