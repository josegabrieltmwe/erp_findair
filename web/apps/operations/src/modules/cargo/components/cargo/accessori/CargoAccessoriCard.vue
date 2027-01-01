<template>
  <component
    :is="embedded ? 'div' : 'section'"
    :class="{ 'card-tmwe': !embedded }"
  >
    <CardHeader
      v-if="!embedded"
      icon="mdi-toggle-switch-outline"
      :title="t('cargo.acccompliance.title')"
    >
      <template #badge>
        <v-chip
          size="x-small"
          variant="tonal"
          :title="
            t('cargo.acccompliance.active_count', {
              n: activeCount,
              total: flagList.length,
            })
          "
        >
          {{ activeCount }}/{{ flagList.length }}
        </v-chip>
      </template>
    </CardHeader>

    <!-- Hielo seco, mercancía peligrosa y palé como chips conmutables (la pista sale al pasar el ratón), y el DGR en la misma fila. -->
    <div class="acc-chips" data-testid="acc-chips">
      <v-chip
        v-for="f in flagList"
        :key="f.key"
        size="small"
        :variant="isOn(f.key) ? 'flat' : 'outlined'"
        :color="isOn(f.key) ? 'primary' : undefined"
        :prepend-icon="isOn(f.key) ? 'mdi-check' : undefined"
        :disabled="cargo.saving"
        :title="f.hint"
        :data-testid="`acc-${f.key}`"
        role="switch"
        :aria-checked="isOn(f.key)"
        @click="toggle(f.key, !isOn(f.key))"
      >
        {{ f.label }}
      </v-chip>
      <!-- Declaración DGR estructurada (número UN, clase, PG, régimen LQ/EQ) — paridad legacy: siempre disponible.
           Persiste en spedizioni_dgr (is_cargo='S') vía DgrDeclarationDialog, aparte del flag booleano. -->
      <v-chip
        size="small"
        variant="tonal"
        :color="dgrPending ? 'warning' : undefined"
        prepend-icon="mdi-hazard-lights"
        data-testid="acc-dgr"
        @click="ui.openModal('dgr')"
      >
        {{ t("cargo.acccompliance.declare_dgr") }}
      </v-chip>
    </div>
    <div v-if="dgrPending" class="acc-dgr__hint">
      {{ t("shipment.dgr.banner") }}
    </div>
  </component>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import CardHeader from "@cargo/components/shell/CardHeader.vue";
import { dgrService } from "@cargo/services/dgr.service";
import type { Cargo } from "@cargo/services/cargo.types";

type AccFlag = "acc_dryice" | "acc_danggoods" | "acc_bancale";

defineProps<{
  /** Dentro de otra tarjeta (Extras): sin marco ni cabecera propios. */
  embedded?: boolean;
}>();

const { t } = useI18n();
const cargo = useCargoStore();
const ui = useUiStore();

// El banner UNR se revela cuando la carga declara mercancía peligrosa o dry ice
// (flags booleanos de spedizioni_cargo). La declaración estructurada (número UN,
// clase, régimen) se gestiona aparte en el diálogo DGR.
const dgrUnrActive = computed<boolean>(
  () => isOn("acc_danggoods") || isOn("acc_dryice"),
);

/** Declaraciones ya guardadas: se releen al cambiar de cargo y al cerrar el diálogo DGR. */
const declared = ref(false);
const dgrPending = computed(() => dgrUnrActive.value && !declared.value);
watch(
  [() => cargo.id, () => ui.activeModal === "dgr"],
  async ([shipmentId, dialogOpen]) => {
    if (dialogOpen) return;
    declared.value = false;
    if (!shipmentId) return;
    try {
      const rows = await dgrService.getDeclarations(shipmentId);
      if (shipmentId === cargo.id) declared.value = rows.length > 0;
    } catch {
      // Sin poder leerlas se deja el aviso: es el lado seguro.
    }
  },
  { immediate: true },
);

/**
 * Compliance / accessoriali flags that exist as columns in
 * `spedizioni_cargo`. Each is persisted as 'S'/'N'.
 *
 * NOTE: the 6 ground-leg flags from the legacy `spedyc_form` (acc_al_piano,
 * acc_privati_p/d, acc_sponda_p/d, acc_consegna_gdo, acc_aree_remote and
 * fermo_deposito) only exist on `spedizioni` (express courier), NOT on
 * `spedizioni_cargo`. They were previously listed here but silently
 * failed to persist. The cargo's pickup/delivery legs handle those via
 * their linked express shipments (`id_spediz_part` / `id_spediz_dest`).
 */
const flagList = computed<{ key: AccFlag; label: string; hint: string }[]>(
  () => [
    {
      key: "acc_dryice",
      label: t("cargo.acccompliance.dry_ice"),
      hint: t("cargo.acccompliance.dry_ice_hint"),
    },
    {
      key: "acc_danggoods",
      label: t("cargo.acccompliance.dangerous"),
      hint: t("cargo.acccompliance.dangerous_hint"),
    },
    {
      key: "acc_bancale",
      label: t("cargo.acccompliance.pallet"),
      hint: t("cargo.acccompliance.pallet_hint"),
    },
    // acc_export / acc_import se editan en el modal de Aduanas (bloques
    // EXPORT/IMPORT) — no se duplican aquí.
  ],
);

const activeCount = computed(
  () => flagList.value.filter((f) => isOn(f.key)).length,
);

function isOn(key: AccFlag): boolean {
  return cargo.cargo?.[key] === "S";
}

async function toggle(key: AccFlag, on: boolean): Promise<void> {
  if (!cargo.id) return;
  await cargo.update({ [key]: on ? "S" : "N" } as Partial<Cargo>);
}
</script>

<style scoped>
.acc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.acc-dgr__hint {
  margin-top: 4px;
  font-size: 11.5px;
  color: rgb(var(--v-theme-warning));
}
</style>
