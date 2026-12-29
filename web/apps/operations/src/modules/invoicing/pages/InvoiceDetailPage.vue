<template>
  <DetailShell storage-key="tmwe:sidebar:operations" hide-platform-nav>
    <!-- Marca: número + estado (fila 1) y fecha · cliente (subtítulo, fila 2). -->
    <template #topbar-title>
      <div class="invoice-head">
        <div class="d-flex align-center ga-3 flex-wrap">
          <v-btn
            variant="text"
            icon="mdi-arrow-left"
            size="small"
            :to="{ name: 'invoicing-list' }"
          />
          <img
            v-if="inv?.partner_logo"
            :src="inv.partner_logo"
            alt="logo"
            class="partner-logo"
          />
          <v-icon v-else icon="mdi-receipt-text" size="22" color="primary" />
          <span class="invoice-head__title"
            >{{ t("invoicing.invoice.title") }} {{ inv?.numero ?? "" }}</span
          >
          <!-- Identificador alfanumerico manual (collaudo 13/11, item 10):
               p. ej. "1938/A" tras reemitir la factura; una nota de credito
               lo usa despues para referenciarla (en vez de caer siempre al
               numero plano). Paridad legacy fatt_f_form.php. -->
          <template v-if="!editingAlfanum">
            <span
              v-if="inv?.numero_alfanum"
              class="text-medium-emphasis text-body-2"
            >
              ({{ inv.numero_alfanum }})
            </span>
            <v-btn
              v-if="caps.canWrite && !store.locked"
              variant="text"
              icon="mdi-pencil-outline"
              size="x-small"
              :title="t('invoicing.invoice.edit_numero_alfanum')"
              @click="openAlfanumEdit"
            />
          </template>
          <template v-else>
            <v-text-field
              v-model="alfanumDraft"
              density="compact"
              variant="outlined"
              hide-details
              style="max-width: 160px"
              :placeholder="t('invoicing.invoice.numero_alfanum_placeholder')"
              @keyup.enter="saveAlfanum"
              @keyup.esc="editingAlfanum = false"
            />
            <v-btn
              variant="text"
              icon="mdi-check"
              size="x-small"
              :loading="store.saving"
              @click="saveAlfanum"
            />
            <v-btn
              variant="text"
              icon="mdi-close"
              size="x-small"
              @click="editingAlfanum = false"
            />
          </template>
          <v-chip :color="sdiColor(inv?.stato_sdi ?? 'N')" size="small" label>
            {{ store.sdi?.stato_label ?? t(`sdi.${inv?.stato_sdi ?? "N"}`) }}
          </v-chip>
          <v-chip
            v-if="store.locked"
            color="warning"
            size="small"
            label
            prepend-icon="mdi-lock"
          >
            {{ t("invoicing.invoice.locked") }}
          </v-chip>
        </div>
        <div class="text-medium-emphasis invoice-head__meta">
          {{ inv?.data_fattura }} · {{ inv?.cliente?.rag_soc }}
        </div>
      </div>
    </template>

    <!-- Acciones (lectura siempre; escritura según capacidades) -->
    <template #topbar-actions>
      <v-btn
        variant="tonal"
        prepend-icon="mdi-file-pdf-box"
        :loading="busy.pdf"
        @click="downloadPdf"
      >
        {{ t("invoicing.actions.download_pdf") }}
      </v-btn>
      <v-btn
        variant="tonal"
        prepend-icon="mdi-file-xml-box"
        :loading="busy.einvoice"
        @click="downloadEInvoice"
      >
        {{ t("invoicing.actions.download_einvoice") }}
      </v-btn>
      <v-btn
        v-if="canEdit"
        variant="tonal"
        prepend-icon="mdi-pencil-outline"
        @click="headerOpen = true"
      >
        {{ t("invoicing.edit.header.button") }}
      </v-btn>
      <v-btn
        v-if="caps.canWrite"
        variant="tonal"
        prepend-icon="mdi-calculator"
        :disabled="store.locked"
        :loading="store.saving"
        @click="store.recalculate()"
      >
        {{ t("invoicing.actions.recalculate") }}
      </v-btn>
      <v-btn
        v-if="isTmwe && canTransmit(caps, audience())"
        variant="tonal"
        color="warning"
        prepend-icon="mdi-state-machine"
        @click="openSdiOverride"
      >
        {{ t("invoicing.sdi_override.button") }}
      </v-btn>
      <v-btn
        v-if="inv?.tipo_fattura === 'P' && canEdit"
        variant="tonal"
        prepend-icon="mdi-currency-eur"
        @click="convertOpen = true"
      >
        {{ t("invoicing.currency_convert.button") }}
      </v-btn>
      <v-btn
        v-if="inv?.tipo_fattura === 'P' && canTransmit(caps, audience())"
        variant="tonal"
        prepend-icon="mdi-file-swap-outline"
        @click="autofacturaOpen = true"
      >
        {{ t("invoicing.autofattura.button") }}
      </v-btn>
      <v-btn
        v-if="canTransmit(caps, audience())"
        variant="tonal"
        prepend-icon="mdi-email-outline"
        @click="emailOpen = true"
      >
        {{ t("invoicing.email.button") }}
      </v-btn>
      <v-btn
        v-if="canTransmit(caps, audience())"
        color="primary"
        prepend-icon="mdi-send"
        :disabled="store.locked"
        :loading="store.saving"
        @click="store.transmit()"
      >
        {{ t("invoicing.actions.transmit") }}
      </v-btn>
      <v-btn
        v-if="caps.canWrite"
        variant="tonal"
        color="error"
        prepend-icon="mdi-file-document-minus"
        @click="creditNoteOpen = true"
      >
        {{ t("invoicing.actions.credit_note") }}
      </v-btn>
      <!-- Solo para facturas RECHAZADAS por SDI (stato_sdi='K'): remediación
           (nota de crédito TD04 + reasignación de expediciones). -->
      <v-btn
        v-if="caps.canWrite && inv?.stato_sdi === 'K'"
        variant="tonal"
        color="warning"
        prepend-icon="mdi-file-restore"
        :loading="busy.remediate"
        @click="remediate"
      >
        {{ t("invoicing.actions.remediate") }}
      </v-btn>
    </template>

    <!-- Menú universal (sustituye a PlatformSidebar vía `hide-platform-nav`). -->
    <template #nav="{ collapsed }">
      <OperationsNav :collapsed="collapsed" />
    </template>

    <!-- Sidebar: estado SDI + timeline — bajo #nav -->
    <template #sidebar="{ collapsed }">
      <div v-if="!collapsed" class="pa-4">
        <div class="text-overline mb-3 d-flex align-center">
          <v-icon icon="mdi-timeline-clock-outline" size="18" class="me-2" />
          {{ t("invoicing.invoice.timeline") }}
        </div>
        <v-timeline
          v-if="timeline.length"
          density="compact"
          side="end"
          align="start"
          truncate-line="both"
        >
          <v-timeline-item
            v-for="(ev, i) in timeline"
            :key="i"
            size="x-small"
            :dot-color="eventColor(ev.type)"
          >
            <div class="text-body-2">{{ ev.label }}</div>
            <div class="text-caption text-medium-emphasis">{{ ev.at }}</div>
          </v-timeline-item>
        </v-timeline>
        <div v-else class="text-medium-emphasis text-body-2">—</div>
      </div>
      <div v-else class="d-flex flex-column align-center pt-3">
        <v-icon icon="mdi-timeline-clock-outline" size="20" />
      </div>
    </template>

    <!-- Estado: cargando -->
    <v-container v-if="store.loading" fluid class="pa-6 d-flex justify-center">
      <v-progress-circular
        indeterminate
        color="primary"
        size="40"
        class="mt-12"
      />
    </v-container>

    <!-- Estado: factura no encontrada / error -->
    <v-container v-else-if="!inv" fluid class="pa-6">
      <v-card variant="flat" class="invoice-list-card text-center pa-10">
        <v-icon
          icon="mdi-receipt-text-remove"
          size="48"
          color="medium-emphasis"
          class="mb-3"
        />
        <div class="text-h6 mb-1">{{ t("invoicing.invoice.not_found") }}</div>
        <div class="text-medium-emphasis mb-4">
          {{ store.error || `#${props.id}` }}
        </div>
        <v-btn
          color="primary"
          variant="tonal"
          prepend-icon="mdi-arrow-left"
          :to="{ name: 'invoicing-list' }"
        >
          {{ t("invoicing.invoice.list") }}
        </v-btn>
      </v-card>
    </v-container>

    <!-- Contenido: líneas + totales -->
    <v-container v-else fluid class="pa-6">
      <!-- Resumen de importes -->
      <v-row class="mb-6">
        <v-col cols="12" sm="4">
          <v-card variant="tonal" color="primary" class="text-center pa-4">
            <div class="text-caption text-medium-emphasis mb-1">
              {{ t("invoicing.invoice.net") }}
            </div>
            <div class="text-h6">{{ money(inv?.importo_netto ?? 0) }}</div>
          </v-card>
        </v-col>
        <v-col cols="12" sm="4">
          <v-card variant="tonal" class="text-center pa-4">
            <div class="text-caption text-medium-emphasis mb-1">
              {{ t("invoicing.invoice.vat") }}
            </div>
            <div class="text-h6">{{ money(inv?.importo_iva ?? 0) }}</div>
          </v-card>
        </v-col>
        <v-col cols="12" sm="4">
          <v-card variant="flat" color="success" class="text-center pa-4">
            <div class="text-caption mb-1">
              {{ t("invoicing.invoice.total") }}
            </div>
            <div class="text-h6 font-weight-bold">{{ money(grandTotal) }}</div>
          </v-card>
        </v-col>
      </v-row>

      <!-- Destinatario (línea tipo A) en su propia tarjeta, no en la tabla -->
      <v-card
        v-if="customerHeader"
        variant="flat"
        class="invoice-list-card mb-4"
      >
        <v-card-text class="py-3">
          <div class="text-overline text-medium-emphasis mb-1">
            {{ t("invoicing.invoice.client") }}
          </div>
          <div
            class="text-body-2"
            style="white-space: pre-line"
            v-html="customerHeader"
          />
        </v-card-text>
      </v-card>

      <!-- Tabla de líneas con filas alternas -->
      <v-card variant="flat" class="invoice-list-card">
        <v-card-title class="text-subtitle-1 d-flex align-center">
          <v-icon icon="mdi-format-list-bulleted" size="20" class="me-2" />
          {{ t("invoicing.invoice.lines") }}
          <v-chip size="x-small" class="ms-2" variant="tonal">{{
            lines.length
          }}</v-chip>
          <v-spacer />
          <v-btn
            v-if="canEdit"
            size="small"
            variant="tonal"
            prepend-icon="mdi-plus"
            @click="openLine(null)"
          >
            {{ t("invoicing.edit.line.add") }}
          </v-btn>
        </v-card-title>
        <v-divider />
        <v-data-table
          :headers="lineHeaders"
          :items="lines"
          :items-per-page="-1"
          density="comfortable"
          hide-default-footer
          class="invoice-lines"
        >
          <template #[`item.descriz`]="{ item }">
            <span
              :class="{ 'font-weight-medium': isHeaderLine(item) }"
              style="white-space: pre-line"
              >{{ cleanDesc(textoLinea(item)) }}</span
            >
          </template>
          <template #[`item.importo_netto`]="{ item }">
            {{ item.importo_netto ? money(item.importo_netto) : "" }}
          </template>
          <template #[`item.aliquota_iva`]="{ item }">
            <span v-if="hasVatInfo(item)" :class="vatRateClass(item)">
              {{ formatRate(item.aliquota_iva) }}
            </span>
          </template>
          <template #[`item.cod_iva`]="{ item }">
            <v-chip
              v-if="hasVatInfo(item) && item.cod_iva"
              size="x-small"
              variant="tonal"
              label
            >
              {{ item.cod_iva }}
            </v-chip>
          </template>
          <template #[`item.importo_iva`]="{ item }">
            {{ item.importo_iva ? money(item.importo_iva) : "" }}
          </template>
          <template #[`item.actions`]="{ item }">
            <template v-if="canEdit && isEditableLine(item)">
              <v-btn
                variant="text"
                icon="mdi-pencil-outline"
                size="x-small"
                :title="t('invoicing.edit.line.edit')"
                @click="openLine(item)"
              />
              <v-btn
                variant="text"
                icon="mdi-delete-outline"
                size="x-small"
                color="error"
                :title="t('invoicing.edit.line.delete')"
                @click="lineToDelete = item"
              />
            </template>
          </template>
          <template #no-data>
            <div class="pa-6 text-medium-emphasis">—</div>
          </template>
        </v-data-table>
      </v-card>

      <!-- Listado de expediciones (riepilogo) — card colapsable, carga lazy -->
      <v-expansion-panels
        v-model="recapOpen"
        class="invoice-list-card mt-4"
        variant="accordion"
      >
        <v-expansion-panel @group:selected="onRecapToggle">
          <v-expansion-panel-title>
            <v-icon icon="mdi-truck-fast-outline" size="20" class="me-2" />
            {{ t("invoicing.invoice.shipments") }}
            <v-chip
              v-if="recapCount"
              size="x-small"
              class="ms-2"
              variant="tonal"
              >{{ recapCount }}</v-chip
            >
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <div v-if="recapLoading" class="d-flex justify-center pa-6">
              <v-progress-circular indeterminate color="primary" size="32" />
            </div>
            <div
              v-else-if="!recapServices.length"
              class="pa-4 text-medium-emphasis"
            >
              —
            </div>
            <div v-else>
              <div v-for="(g, gi) in recapServices" :key="gi" class="mb-4">
                <div class="recap-srv-name">{{ g.service_name }}</div>
                <v-table density="compact" class="recap-table">
                  <thead>
                    <tr>
                      <th>{{ t("invoicing.invoice.date") }}</th>
                      <th>{{ t("invoicing.invoice.recap_dest") }}</th>
                      <th>{{ t("invoicing.invoice.recap_city") }}</th>
                      <th>{{ t("invoicing.invoice.country") }}</th>
                      <th class="text-center">
                        {{ t("invoicing.invoice.recap_colli") }}
                      </th>
                      <th class="text-end">
                        {{ t("invoicing.invoice.recap_weight") }}
                      </th>
                      <th class="text-end">
                        {{ t("invoicing.invoice.recap_cost") }}
                      </th>
                      <th class="text-end">
                        {{ t("invoicing.invoice.recap_fuel") }}
                      </th>
                      <th class="text-end">
                        {{ t("invoicing.invoice.total") }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(s, si) in g.rows" :key="si">
                      <td>{{ s.data }}</td>
                      <td>{{ s.dest }}</td>
                      <td>{{ s.citta }}</td>
                      <td>{{ s.paese }}</td>
                      <td class="text-center">{{ s.colli }}</td>
                      <td class="text-end">{{ s.peso }}</td>
                      <td class="text-end">{{ s.costo }}</td>
                      <td class="text-end">{{ s.fuel }}</td>
                      <td class="text-end">{{ s.totale }}</td>
                    </tr>
                    <tr class="recap-subtot">
                      <td colspan="6">{{ g.service_name }}</td>
                      <td class="text-end">{{ g.tot_costo_fmt }}</td>
                      <td class="text-end">{{ g.tot_fuel_fmt }}</td>
                      <td class="text-end">{{ g.tot_fmt }}</td>
                    </tr>
                  </tbody>
                </v-table>
              </div>
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <!-- Fuel surcharge (líneas tipo F) -->
      <v-card
        v-if="fuelLines.length"
        variant="flat"
        class="invoice-list-card mt-4"
      >
        <v-card-text class="py-3">
          <div class="text-overline text-medium-emphasis mb-1">
            {{ t("invoicing.invoice.fuel_surcharge") }}
          </div>
          <div
            v-for="(f, i) in fuelLines"
            :key="i"
            class="text-caption"
            v-html="textoLinea(f)"
          />
        </v-card-text>
      </v-card>

      <!-- Facturas de proveedor: la factura no electrónica y su detalle (paridad fatt_f_file.php) -->
      <SupplierInvoiceFilesCard
        v-if="store.id && inv?.tipo_fattura === 'P'"
        :key="`files-${store.id}`"
        :invoice-id="store.id"
        :file-extension="inv.file_extension"
        :filed-extension="inv.filed_extension"
        :can-edit="canEdit"
        class="mt-4"
        @changed="store.load(store.id)"
      />

      <!-- Cuotas reales de la factura (cobro, reapertura) -->
      <InvoicePaymentsCard
        v-if="store.id && paymentsCaps.canRead"
        :key="store.id"
        :invoice-id="store.id"
        :can-collect="paymentsCaps.canCollect"
        :can-regenerate="canEdit && paymentsCaps.canCollect"
        class="mt-4"
      />

      <!-- Condiciones de pago (líneas tipo P) -->
      <v-card
        v-if="paymentLines.length"
        variant="flat"
        class="invoice-list-card mt-4"
      >
        <v-card-text class="py-3">
          <div class="text-overline text-medium-emphasis mb-1">
            {{ t("invoicing.invoice.payments") }}
          </div>
          <div
            v-for="(p, i) in paymentLines"
            :key="i"
            class="text-body-2"
            v-html="textoLinea(p)"
          />
        </v-card-text>
      </v-card>

      <!-- Notas de credito relacionadas (N55 collaudo 16/11): si esta factura
           NO es TD04, lista las TD04 emitidas sobre ella; si lo ES, un
           bloque unico con la factura original. Mismo patron visual que
           ShipmentRelationsCard.vue (rel-item/rel-count/rel-empty). -->
      <v-card
        v-if="
          inv?.cod_sdi_TD === 'TD04' || (inv?.note_credito?.length ?? 0) > 0
        "
        variant="flat"
        class="invoice-list-card mt-4 credit-notes-card"
      >
        <v-card-text class="py-3">
          <div class="text-overline text-medium-emphasis mb-1">
            {{ t("invoicing.invoice.credit_notes.title") }}
            <span v-if="inv?.note_credito?.length" class="rel-count">{{
              inv.note_credito.length
            }}</span>
          </div>

          <div v-if="inv?.cod_sdi_TD === 'TD04'" class="rel-block">
            <div class="rel-block__label">
              {{ t("invoicing.invoice.credit_notes.of_invoice") }}
            </div>
            <div class="rel-block__value">
              <router-link
                v-if="inv.nota_credito_di"
                :to="{
                  name: 'invoicing-detail',
                  params: { id: String(inv.nota_credito_di) },
                }"
              >
                #{{ inv.nota_credito_di }}
              </router-link>
              <span v-else>—</span>
            </div>
          </div>

          <div v-else-if="inv?.note_credito?.length" class="rel-items">
            <router-link
              v-for="nc in inv.note_credito"
              :key="nc.id"
              :to="{ name: 'invoicing-detail', params: { id: String(nc.id) } }"
              class="rel-item"
            >
              <v-icon
                icon="mdi-receipt-text-minus-outline"
                size="15"
                class="rel-item__icon"
              />
              <span class="rel-item__text">
                <span class="rel-item__title">{{
                  nc.numero_alfanum || `#${nc.numero}`
                }}</span>
                <span class="rel-item__amount">{{
                  money(nc.importo_netto)
                }}</span>
              </span>
              <v-icon
                icon="mdi-chevron-right"
                size="12"
                class="rel-item__ext"
              />
            </router-link>
          </div>
          <div v-else class="rel-empty">—</div>
        </v-card-text>
      </v-card>

      <!-- «Por qué»: reglas fiscales que produjeron cada línea (F6b) -->
      <WhyPanel v-if="store.id" :invoice-id="store.id" />
    </v-container>

    <InvoiceSdiOverrideDialog
      v-if="isTmwe && canTransmit(caps, audience())"
      v-model="sdiOverrideOpen"
      :current="inv?.stato_sdi ?? 'N'"
      :saving="store.saving"
      :error="sdiOverrideError"
      @save="saveSdiOverride"
    />
    <CurrencyConvertDialog
      v-if="inv?.tipo_fattura === 'P' && canEdit && store.id"
      v-model="convertOpen"
      :invoice-id="store.id"
      :invoice-date="String(inv.data_fattura)"
      @converted="store.load(store.id)"
    />
    <AutofacturaDialog
      v-if="
        inv?.tipo_fattura === 'P' && canTransmit(caps, audience()) && store.id
      "
      v-model="autofacturaOpen"
      :invoice-id="store.id"
      :currency="inv.valuta_sigla"
    />
    <InvoiceEmailDialog
      v-if="canTransmit(caps, audience()) && store.id"
      v-model="emailOpen"
      :invoice-id="store.id"
      @sent="onEmailSent"
    />
    <InvoiceHeaderDialog
      v-if="canEdit && inv"
      v-model="headerOpen"
      :invoice-id="inv.id"
      :original="headerOriginal"
      :saving="store.saving"
      @save="saveHeader"
    />
    <InvoiceLineDialog
      v-if="canEdit"
      v-model="lineOpen"
      :line="lineEditing"
      :saving="store.saving"
      @save="saveLine"
    />
    <ConfirmDialog
      :model-value="!!lineToDelete"
      :title="t('invoicing.edit.line.delete_title')"
      :body="t('invoicing.edit.line.delete_body')"
      :confirm-label="t('invoicing.edit.line.delete')"
      :cancel-label="t('invoicing.edit.cancel')"
      confirm-color="error"
      :loading="store.saving"
      @update:model-value="
        (v: boolean) => {
          if (!v) lineToDelete = null;
        }
      "
      @confirm="removeLine"
    />
    <CreditNoteDialog
      v-if="caps.canWrite"
      v-model="creditNoteOpen"
      :invoice-id="store.id ?? 0"
      :lines="allLines"
      @created="onCreditNoteCreated"
    />
  </DetailShell>
</template>

<script setup lang="ts">
import {
  computed,
  reactive,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
} from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import DetailShell from "@shared/detail/DetailShell.vue";
import OperationsNav from "@shared/platform/OperationsNav.vue";
import { useInvoiceStore } from "../stores/invoice.store";
import { useToastStore } from "../stores/toast.store";
import { capabilities, audience } from "../services/http";
import { canTransmit } from "../services/invoiceActions";
import { einvoiceService, downloadText } from "../services/einvoice.service";
import {
  invoiceService,
  type ShipmentRecapGroup,
} from "../services/invoice.service";
import CreditNoteDialog from "../components/invoice/CreditNoteDialog.vue";
import InvoiceSdiOverrideDialog from "../components/invoice/InvoiceSdiOverrideDialog.vue";
import type { ManualSdiState } from "../services/einvoice.service";
import InvoiceEmailDialog from "../components/invoice/InvoiceEmailDialog.vue";
import CurrencyConvertDialog from "../components/invoice/CurrencyConvertDialog.vue";
import AutofacturaDialog from "../components/invoice/AutofacturaDialog.vue";
import InvoiceHeaderDialog from "../components/invoice/InvoiceHeaderDialog.vue";
import InvoiceLineDialog from "../components/invoice/InvoiceLineDialog.vue";
import ConfirmDialog from "@shared/ui/ConfirmDialog.vue";
import { localizedErrorText } from "@shared/utils/apiError";
import { isEditableLine } from "../services/invoiceEdit.logic";
import type { InvoiceLine } from "../services/invoice.service";
import WhyPanel from "../components/invoice/WhyPanel.vue";
import SupplierInvoiceFilesCard from "../components/invoice/SupplierInvoiceFilesCard.vue";
import InvoicePaymentsCard from "../../payments/components/InvoicePaymentsCard.vue";
import { capabilities as paymentsCapabilities } from "../../payments/env";

const props = defineProps<{ id: string }>();
const { t, te, locale } = useI18n();
const router = useRouter();
const store = useInvoiceStore();
const toasts = useToastStore();
const caps = capabilities();
const paymentsCaps = paymentsCapabilities();

const creditNoteOpen = ref(false);
const busy = reactive({ pdf: false, einvoice: false, remediate: false });

// Edición inline del identificador alfanumérico manual (item 10).
const editingAlfanum = ref(false);
const alfanumDraft = ref("");
function openAlfanumEdit(): void {
  alfanumDraft.value = store.invoice?.numero_alfanum ?? "";
  editingAlfanum.value = true;
}
async function saveAlfanum(): Promise<void> {
  const ok = await store.updateNumeroAlfanum(alfanumDraft.value);
  if (ok) editingAlfanum.value = false;
}

/* ── Edición de cabecera y líneas (factura no transmitida) ── */
const canEdit = computed(() => caps.canWrite && !store.locked);
const isTmwe = computed(() => Boolean(window.__TMWE_OPERATIONS__?.isTmwe));
const sdiOverrideOpen = ref(false);
const sdiOverrideError = ref<string | null>(null);
function openSdiOverride(): void {
  sdiOverrideError.value = null;
  sdiOverrideOpen.value = true;
}
async function saveSdiOverride(p: {
  state: ManualSdiState;
  reason: string;
}): Promise<void> {
  sdiOverrideError.value = null;
  try {
    await store.overrideSdi(p.state, p.reason);
    sdiOverrideOpen.value = false;
    toasts.push("success", t("invoicing.sdi_override.done"));
  } catch (e) {
    sdiOverrideError.value = localizedErrorText(e, { t, te });
  }
}
const emailOpen = ref(false);
const autofacturaOpen = ref(false);
const convertOpen = ref(false);
function onEmailSent(to: string[]): void {
  toasts.push("success", t("invoicing.email.queued", { to: to.join(", ") }));
}
const headerOpen = ref(false);
const lineOpen = ref(false);
const lineEditing = ref<InvoiceLine | null>(null);
const lineToDelete = ref<InvoiceLine | null>(null);

const headerOriginal = computed(() => ({
  data_fattura: String(store.invoice?.data_fattura ?? "").slice(0, 10),
  descriz: store.invoice?.descriz ?? "",
  note: store.invoice?.note ?? "",
}));

function openLine(line: InvoiceLine | null): void {
  lineEditing.value = line;
  lineOpen.value = true;
}

async function saveHeader(patch: Record<string, string>): Promise<void> {
  try {
    await store.editHeader(patch);
    headerOpen.value = false;
    toasts.push("success", t("invoicing.edit.saved"));
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  }
}

async function saveLine(
  patch: Parameters<typeof store.saveLine>[1],
): Promise<void> {
  try {
    await store.saveLine(lineEditing.value?.id ?? null, patch);
    lineOpen.value = false;
    toasts.push("success", t("invoicing.edit.line.saved"));
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  }
}

async function removeLine(): Promise<void> {
  const l = lineToDelete.value;
  if (!l) return;
  try {
    await store.removeLine(l.id);
    toasts.push("success", t("invoicing.edit.line.deleted"));
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    lineToDelete.value = null;
  }
}

// Listado de expediciones (riepilogo) — colapsable, carga lazy al expandir.
const recapOpen = ref<number | undefined>(undefined);
const recapLoading = ref(false);
const recapLoaded = ref(false);
const recapServices = ref<ShipmentRecapGroup[]>([]);
const recapCount = ref(0);

function onRecapToggle(e: { value: boolean }): void {
  if (e.value && !recapLoaded.value && store.id) {
    void loadRecap(store.id);
  }
}

async function loadRecap(id: number): Promise<void> {
  recapLoading.value = true;
  try {
    const res = await invoiceService.shipmentRecap(id);
    recapServices.value = res.services ?? [];
    recapCount.value = res.shipment_count ?? 0;
    recapLoaded.value = true;
  } catch (e) {
    toasts.push("error", String(e));
  } finally {
    recapLoading.value = false;
  }
}

const inv = computed(() => store.invoice);
const allLines = computed(() => store.invoice?.dettagli ?? []);
// La tabla muestra SOLO las líneas de servicio (C/M). El resto (A=cabecera
// cliente, F=fuel, N=resumen IVA, P=condiciones de pago) van en secciones
// propias o se omiten — no como filas sueltas de la tabla.
const lines = computed(() =>
  allLines.value.filter((l) => l.tipo_record === "C" || l.tipo_record === "M"),
);
// Regla: la factura se muestra en el idioma del partner (lingua_fattura).
// Si es EN y la línea tiene descrizEN, se usa; si no, el texto original.
function textoLinea(l: { descriz: string; descrizEN?: string | null }): string {
  return inv.value?.lingua_fattura === "EN" && l.descrizEN
    ? l.descrizEN
    : l.descriz;
}
const customerHeader = computed(() => {
  const a = allLines.value.find((l) => l.tipo_record === "A");
  return a ? textoLinea(a) : "";
});
const fuelLines = computed(() =>
  allLines.value.filter((l) => l.tipo_record === "F"),
);
const paymentLines = computed(() =>
  allLines.value.filter((l) => l.tipo_record === "P"),
);
const timeline = computed(() => store.sdi?.timeline ?? []);

const grandTotal = computed(
  () =>
    Number(inv.value?.importo_netto ?? 0) + Number(inv.value?.importo_iva ?? 0),
);

const lineHeaders = computed(() => [
  { title: t("invoicing.invoice.title"), key: "descriz" },
  {
    title: t("invoicing.invoice.net"),
    key: "importo_netto",
    align: "end" as const,
    width: 130,
  },
  {
    title: t("invoicing.invoice.vat_rate"),
    key: "aliquota_iva",
    align: "end" as const,
    width: 90,
  },
  {
    title: t("invoicing.invoice.vat_code"),
    key: "cod_iva",
    align: "center" as const,
    width: 90,
  },
  {
    title: t("invoicing.invoice.vat"),
    key: "importo_iva",
    align: "end" as const,
    width: 120,
  },
  ...(canEdit.value
    ? [
        {
          title: "",
          key: "actions",
          sortable: false,
          align: "end" as const,
          width: 90,
        },
      ]
    : []),
]);

/** La línea tiene info de IVA mostrable (es una línea de servicio C/M). */
function hasVatInfo(line: {
  tipo_record?: string;
  aliquota_iva?: number | null;
}): boolean {
  const t = line.tipo_record ?? "";
  return (t === "C" || t === "M") && line.aliquota_iva != null;
}

/** Formatea la alícuota como porcentaje ("22%", "0%"). */
function formatRate(rate: number | null | undefined): string {
  const n = Number(rate ?? 0);
  return `${n % 1 === 0 ? n : n.toFixed(2)}%`;
}

/** Resalta en verde las líneas exentas (0%) para que se distingan. */
function vatRateClass(line: { aliquota_iva?: number | null }): string {
  return Number(line.aliquota_iva ?? 0) === 0
    ? "text-success font-weight-medium"
    : "";
}

/** Las líneas tipo A (cabecera cliente) van resaltadas. */
function isHeaderLine(line: { tipo_record?: string }): boolean {
  return (line.tipo_record ?? "") === "A";
}

/** El backend mete <br> en la descripción de la cabecera → salto de línea real. */
function cleanDesc(desc: string | null | undefined): string {
  return (desc ?? "").toString().replace(/<br\s*\/?>/gi, "\n");
}

function money(v: number | string): string {
  const cur = inv.value?.valuta_sigla || "EUR";
  return formatAmount(v, cur, locale.value);
}
function sdiColor(s: string): string {
  return (
    { N: "grey", I: "info", O: "success", K: "error", W: "warning" }[s] ??
    "grey"
  );
}
function eventColor(type: string): string {
  if (type.startsWith("sdi_o")) return "success";
  if (type.startsWith("sdi_k")) return "error";
  if (type === "sent") return "info";
  return "primary";
}

/**
 * Abrir la factura en PDF en otra pestaña. El endpoint emite el PDF binario
 * (inline=1) → el navegador lo muestra en su visor. Se abre la pestaña ANTES
 * del await para que el navegador no la bloquee como popup, y luego se navega.
 */
function downloadPdf(): void {
  if (!store.id) return;
  const base = (window.__TMWE_INVOICING__?.basePath || "/bff/v1").replace(
    /\/$/,
    "",
  );
  const url = `${base}/api_invoice_pdf?id=${store.id}&format=pdf&inline=1`;
  const win = window.open(url, "_blank");
  if (!win) {
    toasts.push("warning", t("invoicing.invoice.popup_blocked"));
  }
}

async function downloadEInvoice(): Promise<void> {
  if (!store.id) return;
  busy.einvoice = true;
  try {
    const res = await einvoiceService.einvoice(store.id);
    const content = res.content ?? res.document ?? "";
    if (!res.validation?.valid) {
      toasts.push(
        "warning",
        `${t("invoicing.invoice.doc_warnings")}: ${res.validation?.errors?.slice(0, 2).join("; ")}`,
      );
    }
    // Avisos no bloqueantes del builder (ej. EndpointID Peppol asumido por formato,
    // VAT mal formado). El documento se genera igual; el operador revisa antes de subir.
    if (res.warnings?.length) {
      toasts.push("warning", res.warnings.slice(0, 2).join("; "));
    }
    downloadText(content, res.filename, res.mime_type ?? "application/xml");
  } catch (e) {
    toasts.push("error", String(e));
  } finally {
    busy.einvoice = false;
  }
}

/**
 * Remedia una factura RECHAZADA por SDI (stato_sdi='K'): emite una nota de
 * crédito TD04 que la anula + reasigna sus expediciones. Pide confirmación
 * porque crea un documento fiscal y mueve las expediciones.
 */
async function remediate(): Promise<void> {
  if (!store.id || inv.value?.stato_sdi !== "K") return;
  if (!window.confirm(t("invoicing.invoice.remediate_confirm"))) return;
  busy.remediate = true;
  try {
    const res = await einvoiceService.remediateRejected(store.id);
    const ncId = res.data?.id;
    toasts.push("success", t("invoicing.invoice.remediate_done"));
    if (ncId) {
      router.push({ name: "invoicing-detail", params: { id: String(ncId) } });
    } else if (store.id) {
      void store.load(store.id);
    }
  } catch (e) {
    toasts.push("error", String(e));
  } finally {
    busy.remediate = false;
  }
}

function onCreditNoteCreated(): void {
  toasts.push("success", t("invoicing.actions.credit_note"));
  if (store.id) void store.load(store.id);
}

function loadFromRoute(): void {
  const id = Number(props.id);
  if (id > 0) void store.load(id);
}

watch(() => props.id, loadFromRoute);
onMounted(loadFromRoute);
onBeforeUnmount(() => store.reset());
</script>

<style scoped lang="scss">
@use "../styles/invoice_table" as inv;

/* Tabla de líneas de la factura unificada con el estándar visual de los
   listados cargo/shipment (ListingDataView) vía el mixin compartido:
   header gradiente + mayúsculas, zebra (pares .022 / impares base) y hover
   con tinte primario + acento izquierdo. Fuente única: _invoice_table.scss. */
.invoice-lines {
  @include inv.inv-table;
}

/* Contenedor con el borde redondeado + token del proyecto (no el v-card
   variant="outlined" de Vuetify, que pinta un borde duro). */
.invoice-list-card {
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  overflow: hidden;
}

/* Notas de credito relacionadas (N55): mismo patron visual que
   ShipmentRelationsCard.vue (rel-item/rel-count/rel-empty), copiado aqui
   porque ese bloque de estilos esta scoped a su propio componente. */
.rel-count {
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
}
.rel-block__label {
  font-size: 11px;
  opacity: 0.6;
}
.rel-block__value {
  font-size: 13px;
  margin-top: 2px;
}
.rel-items {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;
}
.rel-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  text-decoration: none;
  color: rgb(var(--v-theme-on-surface));
  transition: background-color 0.12s ease;
}
.rel-item:hover {
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.rel-item__icon {
  flex: 0 0 auto;
  color: rgb(var(--v-theme-primary));
  opacity: 0.85;
}
.rel-item__text {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  font-size: 12.5px;
}
.rel-item__title {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rel-item__amount {
  font-size: 11px;
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}
.rel-item__ext {
  flex: 0 0 auto;
  opacity: 0;
  color: rgb(var(--v-theme-primary));
  transition: opacity 0.12s ease;
}
.rel-item:hover .rel-item__ext {
  opacity: 0.7;
}
.rel-empty {
  font-size: 12px;
  opacity: 0.35;
  margin-top: 4px;
  padding-left: 2px;
}

/* Cabecera del topbar: título en una línea, fecha·cliente como subtítulo
   debajo. Con `text-h6` + `text-body-2` (interlineado de Vuetify, ~32px +
   20px) el bloque no cabía en la fila de 48px y el texto desbordaba
   visualmente hacia el cuerpo (collaudo 16/11, N38b-bis). Interlineado
   ajustado a 1.2, igual que PlatformTopBar (.ptb-title-main/-sub) y el
   patrón de CargoDetailLayoutV2. Esto cubre el caso de UNA sola línea por
   fila; cuando el número de factura o el cliente son largos, o aparecen
   ambos chips (SDI + bloqueada), la fila de arriba (`flex-wrap`, ver
   template) puede envolver a 2 líneas e igualmente superar los 96px — la
   caja ya no desborda sobre el contenido porque `.dsh-topbar` usa
   `min-height` y su fila del grid usa `minmax(…, auto)` (ver DetailShell.vue,
   collaudo 17/11, N67). */
.invoice-head {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding-block: 0;
}
.invoice-head__title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
}
.invoice-head__meta {
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.2;
  padding-left: 4px;
}
.partner-logo {
  max-height: 28px;
  max-width: 120px;
  object-fit: contain;
}

/* Riepilogo de expediciones (card colapsable) */
.recap-srv-name {
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
  font-size: 13px;
  margin-bottom: 4px;
}
.recap-table :deep(thead th) {
  font-size: 10px;
  text-transform: uppercase;
  color: rgb(var(--v-theme-on-surface-variant));
  white-space: nowrap;
}
.recap-table :deep(tbody td) {
  font-size: 11px;
}
.recap-table :deep(tr.recap-subtot td) {
  font-weight: 700;
  background: rgba(var(--v-theme-warning), 0.12);
}
</style>
