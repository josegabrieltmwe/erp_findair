<template>
  <div v-if="change" class="rc-notice">
    <v-alert
      v-if="legs.length"
      type="warning"
      variant="tonal"
      density="compact"
      closable
      class="mb-2"
      @click:close="store.dismissAirportChange()"
    >
      <div class="font-weight-medium">
        {{ t("cargo.routechange.legs_title") }}
      </div>
      <div
        v-for="leg in legs"
        :key="leg.role"
        class="d-flex align-center flex-wrap ga-2 mt-1"
      >
        <span>
          {{
            t("cargo.routechange.leg_line", {
              role: t(`cargo.linked.role_name_${leg.role}`),
              id: leg.shipment_id,
              sigla: leg.terminal,
            })
          }}
        </span>
        <v-btn
          v-if="leg.editable"
          size="x-small"
          variant="flat"
          color="primary"
          :loading="busy === leg.role"
          :disabled="busy !== null"
          @click="update(leg.role)"
        >
          {{ t("cargo.routechange.update_leg") }}
        </v-btn>
        <span v-else class="text-caption text-medium-emphasis">
          {{ t(`cargo.routechange.reason_${leg.reason ?? "unknown"}`) }}
        </span>
      </div>
    </v-alert>

    <v-alert
      v-if="flightChosen"
      type="info"
      variant="tonal"
      density="compact"
      closable
      class="mb-2"
      @click:close="store.dismissAirportChange()"
    >
      {{ t("cargo.routechange.flight_title") }}
      <div class="text-caption">{{ t("cargo.routechange.flight_hint") }}</div>
    </v-alert>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useCargoFlightManagerStore } from "@cargo/stores/cargo_flight_manager.store";
import type { LegRole } from "@cargo/services/terminal_address.service";

/**
 * Aviso tras cambiar un aeropuerto del cargo:
 *  - tramos express ya creados que llevan la dirección del terminal anterior (se actualizan a petición, solo los editables);
 *  - vuelo/tarifa ya elegidos para la ruta anterior. No se cancela ni se re-cotiza nada solo: la persona decide.
 */
const { t } = useI18n();
const store = useCargoStore();
const manager = useCargoFlightManagerStore();
const { airportChange: change, cargo } = storeToRefs(store);
const busy = ref<LegRole | null>(null);

const legs = computed(() => change.value?.legs ?? []);

function hasFlight(): boolean {
  if (manager.rate || manager.hasActiveBooking) return true;
  const c = cargo.value as unknown as Record<string, unknown> | null;
  if (!c) return false;
  if (String(c["flight_num1"] ?? "") !== "") return true;
  return !["", "0"].includes(String(c["id_rate_webcargo"] ?? ""));
}

// Foto en el momento del cambio: una tarifa elegida DESPUÉS ya es de la ruta nueva.
const flightChosen = ref(false);
watch(change, (next) => (flightChosen.value = !!next && hasFlight()), {
  immediate: true,
});

async function update(role: LegRole): Promise<void> {
  busy.value = role;
  try {
    await store.syncLegTerminal(role);
  } finally {
    busy.value = null;
  }
}
</script>
