<template>
  <v-card border rounded="lg">
    <v-card-title
      class="d-flex align-center text-subtitle-2 font-weight-medium px-4 py-3"
    >
      <v-icon icon="mdi-check-decagram-outline" size="18" class="me-2" />
      {{ t("cargo.delivery.title") }}
    </v-card-title>
    <v-divider />
    <v-card-text>
      <v-row dense>
        <v-col cols="12" md="6">
          <!-- FK a tracking_pubblico: se elige por descripción, no por número. -->
          <v-autocomplete
            v-model="consegnaStatoView"
            :items="statusItems"
            :label="t('cargo.delivery.status')"
            clearable
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-text-field
            v-model="consegnaDataView"
            :label="t('cargo.delivery.delivered_datetime')"
            @blur="consegnaData.commit"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-text-field
            v-model="consegnaFirma.local"
            :label="t('cargo.delivery.signature')"
            @blur="consegnaFirma.commit"
          />
        </v-col>
      </v-row>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useFieldBinding } from "@cargo/composables/useFieldBinding";
import {
  deliveryStatusService,
  type DeliveryStatus,
} from "@shared/services/delivery_status.service";

const { t } = useI18n();

const consegnaStato = useFieldBinding("consegna_stato", "");
const consegnaData = useFieldBinding("consegna_data", "");
const consegnaFirma = useFieldBinding("consegna_firma", "");

const statuses = ref<DeliveryStatus[]>([]);
onMounted(async () => {
  statuses.value = await deliveryStatusService.list();
});
const statusItems = computed(() =>
  statuses.value.map((s) => ({ value: String(s.id), title: s.description })),
);
const consegnaStatoView = computed<string | null>({
  get: () => {
    const v = String(consegnaStato.local ?? "");
    return v === "" || v === "0" ? null : v;
  },
  set: (v) => {
    consegnaStato.local = v ?? "0";
    void consegnaStato.commit();
  },
});
// La BD guarda «sin entregar» como 0000-00-00 00:00:00: se muestra vacío y no se guarda nada si no se escribe.
const consegnaDataView = computed<string>({
  get: () => {
    const v = String(consegnaData.local ?? "");
    return v.startsWith("0000-00-00") ? "" : v;
  },
  set: (v) => {
    consegnaData.local = v;
  },
});
</script>
