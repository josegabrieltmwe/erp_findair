<template>
  <v-card variant="flat" class="supplier-files-card">
    <v-card-title class="text-subtitle-1 d-flex align-center">
      <v-icon icon="mdi-paperclip" size="20" class="me-2" />
      {{ t("invoicing.supplier_files.title") }}
    </v-card-title>
    <v-divider />
    <v-list density="comfortable">
      <v-list-item
        v-for="kind in kinds"
        :key="kind"
        :title="t(`invoicing.supplier_files.${kind}`)"
        :subtitle="
          has(kind)
            ? t('invoicing.supplier_files.present')
            : t('invoicing.supplier_files.missing')
        "
      >
        <template #append>
          <v-btn
            v-if="has(kind)"
            size="small"
            variant="tonal"
            prepend-icon="mdi-download"
            :loading="busy === `get-${kind}`"
            @click="download(kind)"
          >
            {{ t("invoicing.supplier_files.download") }}
          </v-btn>
          <v-btn
            v-if="canEdit"
            size="small"
            variant="text"
            class="ms-2"
            prepend-icon="mdi-upload"
            :loading="busy === `put-${kind}`"
            @click="pick(kind)"
          >
            {{
              has(kind)
                ? t("invoicing.supplier_files.replace")
                : t("invoicing.supplier_files.upload")
            }}
          </v-btn>
        </template>
      </v-list-item>
    </v-list>
    <input ref="input" type="file" hidden :accept="accept" @change="onPicked" />
  </v-card>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { localizedErrorText } from "@shared/utils/apiError";
import { useToastStore } from "../../stores/toast.store";
import { downloadBase64 } from "../../services/einvoice.service";
import {
  SUPPLIER_FILE_EXTENSIONS,
  hasSupplierFile,
  supplierFileProblem,
  supplierInvoiceApi,
  type SupplierFileKind,
} from "../../services/supplierInvoice.service";

const props = defineProps<{
  invoiceId: number;
  fileExtension?: string | null;
  filedExtension?: string | null;
  /** Factura editable y permiso de escritura. */
  canEdit: boolean;
}>();
const emit = defineEmits<{ (e: "changed"): void }>();

const { t, te } = useI18n();
const toasts = useToastStore();
const kinds: SupplierFileKind[] = ["invoice", "detail"];
const accept = SUPPLIER_FILE_EXTENSIONS.map((e) => `.${e}`).join(",");
const input = ref<HTMLInputElement | null>(null);
const target = ref<SupplierFileKind>("invoice");
const busy = ref<string | null>(null);

function has(kind: SupplierFileKind): boolean {
  return hasSupplierFile(
    {
      file_extension: props.fileExtension,
      filed_extension: props.filedExtension,
    },
    kind,
  );
}

async function download(kind: SupplierFileKind): Promise<void> {
  busy.value = `get-${kind}`;
  try {
    const f = await supplierInvoiceApi.getFile(props.invoiceId, kind);
    downloadBase64(f.content, f.filename, f.mime_type);
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    busy.value = null;
  }
}

function pick(kind: SupplierFileKind): void {
  target.value = kind;
  input.value?.click();
}

async function onPicked(ev: Event): Promise<void> {
  const el = ev.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = ""; // permite elegir el mismo fichero otra vez
  if (!file) return;
  const problem = supplierFileProblem(file.name, file.size);
  if (problem) {
    toasts.push("error", t(`invoicing.supplier_files.problem.${problem}`));
    return;
  }
  const kind = target.value;
  busy.value = `put-${kind}`;
  try {
    await supplierInvoiceApi.uploadFile(props.invoiceId, kind, file);
    toasts.push("success", t("invoicing.supplier_files.saved"));
    emit("changed");
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    busy.value = null;
  }
}
</script>

<style scoped>
.supplier-files-card {
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  overflow: hidden;
}
</style>
