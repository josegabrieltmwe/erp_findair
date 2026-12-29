<template>
  <div class="aut-page">
    <div class="aut-toolbar">
      <v-btn
        variant="text"
        prepend-icon="mdi-arrow-left"
        :to="{ name: 'payments' }"
      >
        {{ t("payments.authorizations.back") }}
      </v-btn>
      <h1 class="aut-title">{{ t("payments.authorizations.title") }}</h1>
      <v-chip v-if="!loading && !errorKind" size="small" variant="tonal">{{
        total
      }}</v-chip>
      <v-spacer />
      <v-btn
        variant="tonal"
        prepend-icon="mdi-refresh"
        :loading="loading"
        @click="load"
      >
        {{ t("payments.authorizations.refresh") }}
      </v-btn>
      <!-- Alta en nombre del cliente: solo con payment_gateways:write. -->
      <v-btn
        v-if="canWrite"
        color="primary"
        prepend-icon="mdi-plus"
        data-testid="authorization-create-open"
        @click="createOpen = true"
      >
        {{ t("payments.authorizations.create.open") }}
      </v-btn>
    </div>

    <div class="text-body-2 text-medium-emphasis">
      {{ t("payments.authorizations.intro") }}
    </div>

    <div class="aut-filters">
      <v-select
        v-model="status"
        :items="statusItems"
        :label="t('payments.authorizations.col.status')"
        clearable
        variant="outlined"
        density="comfortable"
        hide-details
        data-testid="authorization-status-filter"
      />
      <CustomerPicker
        v-model="customerId"
        :label="t('payments.surcharges.customer_filter')"
      />
    </div>

    <v-alert
      v-if="errorKind"
      :type="errorKind === 'forbidden' ? 'warning' : 'error'"
      variant="tonal"
      density="compact"
      data-testid="authorization-load-error"
    >
      {{ t(`payments.surcharges.errors.${errorKind}`) }}
    </v-alert>

    <div v-else-if="loading && !rows.length" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate color="primary" size="32" />
    </div>

    <v-alert
      v-else-if="!rows.length"
      type="info"
      variant="tonal"
      density="compact"
      data-testid="authorization-empty"
    >
      {{ t("payments.authorizations.empty") }}
    </v-alert>

    <div v-else class="aut-list" data-testid="authorization-table">
      <ListingDataView
        :source="listSource"
        :headers="listHeaders"
        :selected="[]"
        mode="paginated"
        :sort-key-map="{}"
        :selectable="false"
      >
        <template #[`cell.public_id`]="{ item }">
          <span class="aut-mono">{{ (item as AuthRow).public_id }}</span>
        </template>
        <template #[`cell.customer`]="{ item }">
          {{ (item as AuthRow).customer_name || "" }}
          <span class="text-medium-emphasis"
            >#{{ (item as AuthRow).customer_id }}</span
          >
        </template>
        <!-- Solo el tipo de medio: el API no guarda ni devuelve datos de la tarjeta (decisión 2026-11-26). -->
        <template #[`cell.method`]="{ item }">
          <span
            :data-testid="`authorization-method-${(item as AuthRow).public_id}`"
          >
            <v-icon
              :icon="methodIcon((item as AuthRow).method_type)"
              size="16"
              class="me-1"
            />
            {{ t(methodLabelKey((item as AuthRow).method_type)) }}
          </span>
        </template>
        <template #[`cell.status`]="{ item }">
          <v-chip
            :color="authorizationStatusColor((item as AuthRow).status)"
            size="small"
            label
            variant="tonal"
          >
            {{
              t(`payments.authorizations.status.${(item as AuthRow).status}`)
            }}
          </v-chip>
          <div
            v-if="(item as AuthRow).failure_code"
            class="text-caption text-error"
          >
            {{ (item as AuthRow).failure_code }}
          </div>
          <div
            v-if="(item as AuthRow).revoked_at"
            class="text-caption text-medium-emphasis"
          >
            {{
              t("payments.authorizations.revoked_on", {
                date: fmtDate((item as AuthRow).revoked_at),
              })
            }}
          </div>
        </template>
        <template #[`cell.caps`]="{ item }">
          <span class="text-caption">
            {{
              formatMinor(
                (item as AuthRow).max_charge_minor,
                (item as AuthRow).currency,
                String(locale),
              )
            }}
            <br />
            {{
              t("payments.authorizations.per_month", {
                amount: formatMinor(
                  (item as AuthRow).max_month_minor,
                  (item as AuthRow).currency,
                  String(locale),
                ),
              })
            }}
          </span>
        </template>
        <template #[`cell.terms`]="{ item }">
          <span class="text-caption">
            {{
              t("payments.authorizations.terms_days", {
                notice: (item as AuthRow).notice_days,
                dispute: (item as AuthRow).dispute_days,
              })
            }}
          </span>
        </template>
        <template #[`cell.consent`]="{ item }">
          <span class="text-caption">
            {{ (item as AuthRow).consent_text_version }}
            <br />
            {{ fmtDate((item as AuthRow).consent_at) }}
          </span>
        </template>
        <template #[`cell.actions`]="{ item }">
          <v-btn
            v-for="a in actionsOf(item as AuthRow)"
            :key="a"
            size="small"
            variant="tonal"
            color="warning"
            :data-testid="`authorization-${a}-${(item as AuthRow).public_id}`"
            @click.stop="askRevoke(item as AuthRow)"
          >
            {{ t("payments.authorizations.revoke") }}
          </v-btn>
        </template>
      </ListingDataView>
    </div>

    <AuthorizationCreateDialog v-model="createOpen" @created="load" />

    <!-- Confirmación de revocación: retirar el permiso es un derecho del cliente y no mueve dinero. -->
    <v-dialog v-model="revokeOpen" max-width="440" persistent>
      <v-card>
        <v-card-title class="text-subtitle-1">{{
          t("payments.authorizations.revoke_title")
        }}</v-card-title>
        <v-card-text>
          <div class="text-body-2 mb-2">
            {{ t("payments.authorizations.revoke_body") }}
          </div>
          <v-alert
            v-if="revokeError"
            type="error"
            variant="tonal"
            density="compact"
            data-testid="revoke-error"
          >
            {{ t(`payments.surcharges.errors.${revokeError}`) }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            variant="text"
            :disabled="revoking"
            @click="revokeOpen = false"
            >{{ t("common.cancel") }}</v-btn
          >
          <v-btn
            color="warning"
            :loading="revoking"
            data-testid="revoke-confirm"
            @click="doRevoke"
          >
            {{ t("payments.authorizations.revoke") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * «Autorizaciones de cobro»: pantalla de personal y partner para consultar, dar de alta y revocar las autorizaciones que
 * firman sus clientes para que el vendedor les cobre después recargos (sobrepeso, oversize u otros) sin que estén presentes.
 *
 * Datos: `GET api_pay_authorizations` paginado (servidor), con filtro por estado y por cliente. El partner sale del token; el
 * filtro de cliente solo estrecha su propia cartera. El personal ve el tipo de medio (tarjeta o SEPA), topes y plazos
 * aceptados, versión y fecha del consentimiento, fecha de revocación, `failure_code` y el estado; NUNCA datos de la tarjeta
 * (marca, últimos 4, caducidad: el sistema guarda solo la autorización desde el 2026-11-26), referencias del proveedor,
 * cuenta de pasarela, IP ni user agent (la API no los envía).
 *
 * Permisos (solo UX; el API autoriza): ver exige `payment_gateways:read` (guard de ruta); dar de alta y revocar exigen
 * `payment_gateways:write`, y sin él no se pinta ningún botón. El alta es el diálogo `AuthorizationCreateDialog`
 * (apagada por defecto en el servidor: 503 `PAYMENT_NOT_ACTIVE`); revocar y leer funcionan siempre.
 *
 * Errores de carga: 403 -> aviso de permiso; cualquier otro -> aviso de error SIN lista vacía. Lógica pura en
 * `components/authorizationsModel.ts` y `components/surchargesModel.ts`.
 */
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useAccess } from "@shared/composables/useAccess";
import {
  PAY_AUTHORIZATION_STATUSES,
  payAuthorizations,
  type PayAuthorization,
  type PayAuthorizationStatus,
} from "@shared/payment_gateways/services/paymentGateways.service";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { usePagedListSource } from "@shared/listing/usePagedListSource";
import type { DataTableHeader } from "@shared/listing/types";
import AuthorizationCreateDialog from "../components/AuthorizationCreateDialog.vue";
import CustomerPicker from "../components/CustomerPicker.vue";
import { useToastStore } from "../stores/toast.store";
import {
  authorizationStatusColor,
  availableAuthorizationActions,
  methodIcon,
  methodLabelKey,
  type AuthorizationAction,
} from "../components/authorizationsModel";
import {
  SURCHARGE_PER_PAGE,
  canWriteSurcharges,
  classifySurchargeError,
  formatApiDateTime,
  formatMinor,
  pageCount,
  type SurchargeErrorKind,
} from "../components/surchargesModel";

const { t, locale } = useI18n();
const { access } = useAccess();
const toasts = useToastStore();

const canWrite = computed(() => canWriteSurcharges(access.value));
const statusItems = computed(() =>
  PAY_AUTHORIZATION_STATUSES.map((v) => ({
    value: v,
    title: t(`payments.authorizations.status.${v}`),
  })),
);

const rows = ref<PayAuthorization[]>([]);
const total = ref(0);
const page = ref(1);
const perPage = ref(SURCHARGE_PER_PAGE);
const loading = ref(false);
const errorKind = ref<SurchargeErrorKind | null>(null);
const status = ref<PayAuthorizationStatus | null>(null);
const customerId = ref<number | null>(null);
const createOpen = ref(false);

const revokeOpen = ref(false);
const revokeTarget = ref<PayAuthorization | null>(null);
const revoking = ref(false);
const revokeError = ref<SurchargeErrorKind | null>(null);

/** Fechas con el formato del idioma de la interfaz. */
function fmtDate(value: string | null | undefined): string {
  return formatApiDateTime(value, String(locale.value));
}

function actionsOf(r: PayAuthorization): AuthorizationAction[] {
  return availableAuthorizationActions(r, access.value);
}

/** Carga la página actual; ante un error vacía la lista y guarda el tipo (la plantilla pinta el aviso, no «sin autorizaciones»). */
type AuthRow = PayAuthorization & { id: number };
const listSource = usePagedListSource({
  rows,
  total,
  page,
  perPage,
  loading,
  reload: () => load(),
});
const listHeaders = computed<DataTableHeader[]>(() => [
  {
    title: t("payments.authorizations.col.id"),
    key: "public_id",
    sortable: false,
  },
  { title: t("payments.list.customer"), key: "customer", sortable: false },
  {
    title: t("payments.authorizations.col.method"),
    key: "method",
    sortable: false,
  },
  {
    title: t("payments.authorizations.col.status"),
    key: "status",
    sortable: false,
  },
  {
    title: t("payments.authorizations.col.caps"),
    key: "caps",
    sortable: false,
    align: "end",
  },
  {
    title: t("payments.authorizations.col.terms"),
    key: "terms",
    sortable: false,
  },
  {
    title: t("payments.authorizations.col.consent"),
    key: "consent",
    sortable: false,
  },
  {
    title: t("payments.authorizations.col.actions"),
    key: "actions",
    sortable: false,
    align: "end",
  },
]);

async function load(): Promise<void> {
  loading.value = true;
  errorKind.value = null;
  try {
    const res = await payAuthorizations.list({
      status: status.value ?? undefined,
      customerId: customerId.value ?? undefined,
      page: page.value,
      perPage: perPage.value,
    });
    rows.value = res.rows;
    total.value = res.total;
    const last = pageCount(res.total, res.perPage);
    if (!res.rows.length && res.total > 0 && page.value > last) {
      page.value = last;
    }
  } catch (e) {
    rows.value = [];
    total.value = 0;
    errorKind.value = classifySurchargeError(e);
  } finally {
    loading.value = false;
  }
}

function askRevoke(r: PayAuthorization): void {
  revokeTarget.value = r;
  revokeError.value = null;
  revokeOpen.value = true;
}

async function doRevoke(): Promise<void> {
  if (!revokeTarget.value) return;
  revoking.value = true;
  revokeError.value = null;
  try {
    await payAuthorizations.revoke(revokeTarget.value.public_id);
    toasts.push("success", t("payments.authorizations.revoked_done"));
    revokeOpen.value = false;
    await load();
  } catch (e) {
    revokeError.value = classifySurchargeError(e);
  } finally {
    revoking.value = false;
  }
}

watch([status, customerId], () => {
  if (page.value !== 1) page.value = 1;
  else void load();
});
watch(page, () => void load());
onMounted(() => void load());
</script>

<style scoped>
.aut-page {
  padding: 16px 20px 40px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.aut-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.aut-title {
  font-size: 1.25rem;
  font-weight: 600;
}
.aut-filters {
  display: grid;
  /* `minmax(0, …)`: sin el 0 las pistas no encogen por debajo del contenido y en móvil (390 px) los filtros desbordaban. */
  grid-template-columns: minmax(0, 260px) minmax(0, 420px);
  gap: 12px;
}
/* En pantallas estrechas los dos filtros se apilan a todo el ancho. */
@media (max-width: 640px) {
  .aut-filters {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* Columna flex: Vuetify da a .v-alert `flex: 1 1 0%`, que en vertical colapsa su alto y recorta el texto. */
.aut-page > * {
  flex: 0 0 auto;
}
/* Alto acotado: el paginado vive dentro del listado, como en el resto de listados. */
.aut-list {
  display: flex;
  flex-direction: column;
  height: clamp(380px, 60vh, 720px);
  position: relative;
}
.aut-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8rem;
}
</style>
