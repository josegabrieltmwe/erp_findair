/** Cuerpo de cada tipo de cola; lo comparten «Hoy» y el cockpit. */
import { defineAsyncComponent } from "vue";

export const QUEUE_BODIES = {
  shipment: defineAsyncComponent(() => import("./ShipmentQueue.vue")),
  pickup: defineAsyncComponent(() => import("./PickupQueue.vue")),
  giacenze: defineAsyncComponent(() => import("./GiacenzeQueue.vue")),
  cargo: defineAsyncComponent(() => import("./CargoQueue.vue")),
  crm: defineAsyncComponent(() => import("./CrmQueue.vue")),
  payments: defineAsyncComponent(() => import("./PaymentsQueue.vue")),
};
