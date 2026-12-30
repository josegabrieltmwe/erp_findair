<template>
  <div>
    <CmSectionHeader
      :title="t('sections.email_templates')"
      :subtitle="t('email_templates.subtitle')"
    />

    <v-card class="pa-4 mb-4" variant="outlined">
      <div
        style="display: flex; gap: 12px; flex-wrap: wrap; align-items: center"
      >
        <v-text-field
          v-model="search"
          :prepend-inner-icon="mdiMagnify"
          :label="t('email_templates.search')"
          density="compact"
          hide-details
          clearable
          style="max-width: 280px"
        />
        <v-select
          v-model="tipoFilter"
          :items="tipoItems"
          :label="t('email_templates.filter_tipo')"
          density="compact"
          hide-details
          clearable
          style="max-width: 200px"
        />
        <v-select
          v-model="linguaFilter"
          :items="linguaItems"
          :label="t('email_templates.filter_lingua')"
          density="compact"
          hide-details
          clearable
          style="max-width: 200px"
        />
        <v-select
          v-model="statusFilter"
          :items="statusItems"
          :label="t('email_templates.filter_status')"
          density="compact"
          hide-details
          style="max-width: 200px"
        />
        <!--
          Solo TMWE: un partner ve únicamente las suyas, así que el filtro no
          le aportaría nada (y el backend lo ignoraría igualmente).
        -->
        <v-select
          v-if="isTmwe"
          v-model="ownerFilter"
          :items="ownerItems"
          :label="t('email_templates.filter_owner')"
          density="compact"
          hide-details
          clearable
          style="max-width: 220px"
        />
        <v-spacer />
        <v-btn
          class="cm-btn-accent"
          variant="flat"
          :prepend-icon="mdiPlus"
          @click="openCreate"
        >
          {{ t("email_templates.new") }}
        </v-btn>
      </div>
    </v-card>

    <CmAsyncSection
      :loading="loading"
      :error="error"
      :empty="!loading && !error && filtered.length === 0"
      :data="filtered"
      loading-type="skeleton"
      :skeleton-rows="8"
      :skeleton-cols="6"
      @clear-error="error = null"
    >
      <template #empty>
        <CmEmptyState
          :icon="mdiEmailEditOutline"
          :title="t('email_templates.empty')"
        />
      </template>

      <template #default>
        <v-card variant="outlined">
          <ListingDataView
            :source="listSource"
            :headers="headers"
            :selected="[]"
            :sort-key-map="{}"
            mode="paginated"
            :selectable="false"
          >
            <template #[`cell.tipo`]="{ item }">
              <code>{{ tpl(item).tipo }}</code>
            </template>
            <template #[`cell.lingua`]="{ item }">
              {{ localeName(tpl(item).lingua) }}
            </template>
            <template #[`cell.owner`]="{ item }">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="tpl(item).id_anagrafica === 1 ? 'primary' : undefined"
              >
                {{
                  tpl(item).id_anagrafica === 1
                    ? t("email_templates.owner_base")
                    : ownerNames[tpl(item).id_anagrafica] ||
                      `#${tpl(item).id_anagrafica}`
                }}
              </v-chip>
            </template>
            <template #[`cell.descriz`]="{ item }">
              {{ tpl(item).descriz || "—" }}
            </template>
            <template #[`cell.oggetto`]="{ item }">
              <span class="et-subject">{{ tpl(item).oggetto || "—" }}</span>
            </template>
            <template #[`cell.status`]="{ item }">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="statusColor(tpl(item).status)"
              >
                {{ t(`email_templates.status_${tpl(item).status}`) }}
              </v-chip>
            </template>
            <template #[`cell.engine`]="{ item }">
              <v-chip
                size="x-small"
                :color="tpl(item).engine === 'modern' ? 'primary' : undefined"
                variant="tonal"
              >
                {{
                  tpl(item).engine === "modern"
                    ? t("email_templates.engine_modern")
                    : t("email_templates.engine_legacy")
                }}
              </v-chip>
            </template>
            <template #[`cell.channel`]="{ item }">
              <span
                class="et-channels"
                :title="t(`email_templates.ch_${tpl(item).channel}`)"
                >{{ CHANNEL_ICON[tpl(item).channel] }}</span
              >
            </template>
            <template #[`cell.actions`]="{ item }">
              <CmRowActions :actions="actionsFor(tpl(item))" />
            </template>
          </ListingDataView>
        </v-card>

        <div class="text-caption mt-2">
          {{ t("email_templates.total", { n: filtered.length }) }}
        </div>
      </template>
    </CmAsyncSection>

    <EmailTemplateEditor
      v-model="editorOpen"
      :template-id="editingId"
      :clone-from="cloneFrom"
      :type-items="tipoItems"
      @saved="onSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  mdiPlus,
  mdiPencil,
  mdiMagnify,
  mdiEmailEditOutline,
  mdiContentCopy,
  mdiEyeOutline,
  mdiPublish,
  mdiArchiveArrowDownOutline,
} from "@mdi/js";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { useClientSideListSource } from "@shared/listing/useClientSideListSource";
import type { DataTableHeader } from "@shared/listing/types";
import CmSectionHeader from "@shared/anagrafiche/components/CmSectionHeader.vue";
import CmRowActions, {
  type RowAction,
} from "@shared/anagrafiche/components/CmRowActions.vue";
import CmAsyncSection from "@shared/anagrafiche/components/CmAsyncSection.vue";
import CmEmptyState from "@shared/anagrafiche/components/CmEmptyState.vue";
import { useToastStore } from "@shared/anagrafiche/stores/toast.store";
import { useConfirm } from "@shared/anagrafiche/composables/useConfirm";
import EmailTemplateEditor from "../components/EmailTemplateEditor.vue";
import { useIsTmwe } from "../useIsTmwe";
import { anagraficaService } from "@shared/anagrafiche/services/anagrafica.service";
import {
  emailTemplatesService,
  TEMPLATE_LOCALES,
  type EmailTemplate,
  type TemplateChannel,
  type TemplateStatus,
} from "../services/emailTemplates.service";

/** Fila con el motor ya derivado, para no calcularlo en el template. */
type Row = EmailTemplate & { engine: "legacy" | "modern" };

const { t, locale } = useI18n();
const toast = useToastStore();
const confirm = useConfirm();

const rows = ref<Row[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const search = ref("");
const tipoFilter = ref<string | null>(null);
const linguaFilter = ref<string | null>(null);
const ownerFilter = ref<number | null>(null);
/**
 * `open` = borradores y publicadas (lo habitual); las archivadas quedan fuera
 * del listado salvo que se pidan, porque son la historia y no se usan.
 */
const statusFilter = ref<TemplateStatus | "open" | "all">("open");

const CHANNEL_ICON: Record<TemplateChannel, string> = {
  email: "✉",
  sms: "✆",
  fax: "🖷",
  letter: "✉︎",
  none: "—",
};

const statusItems = computed(() =>
  (["open", "active", "draft", "archived", "all"] as const).map((v) => ({
    value: v,
    title: t(`email_templates.status_${v}`),
  })),
);

function statusColor(s: TemplateStatus): string | undefined {
  if (s === "active") return "success";
  if (s === "draft") return "warning";
  return undefined;
}

/** Nombre del idioma en el idioma de la interfaz (`zh-Hans` → «chino simplificado»). */
function localeName(tag: string): string {
  try {
    return (
      new Intl.DisplayNames([locale.value], { type: "language" }).of(tag) ?? tag
    );
  } catch {
    return tag;
  }
}

/**
 * TMWE gestiona las plantillas BASE (id_anagrafica = 1) y las de cualquier
 * partner; un partner solo las suyas. El backend ya lo impone — esto solo
 * decide qué controles tiene sentido mostrar.
 */
const isTmwe = computed(() => useIsTmwe());

/** id_anagrafica → razón social, para no mostrar números sueltos. */
const ownerNames = ref<Record<number, string>>({});

const editorOpen = ref(false);
const editingId = ref<number | null>(null);
/** Plantilla de partida al duplicar. null = crear en blanco. */
const cloneFrom = ref<number | null>(null);

/**
 * Misma regla que el backend (Modelli_Render_Service::RE_MODERN). Se duplica
 * a propósito para poder etiquetar el listado sin una llamada por fila; el
 * backend sigue siendo la autoridad al renderizar.
 */
const RE_MODERN = /\{\{[-~\s]*[A-Za-z_0-9[('"]|\{%[-~\s]*[A-Za-z]/;

function detectEngine(row: EmailTemplate): "legacy" | "modern" {
  if (row.engine_kind === "twig") return "modern";
  const src = `${row.oggetto ?? ""}\n${row.html ?? ""}`;
  return RE_MODERN.test(src) ? "modern" : "legacy";
}

const tipoItems = computed(() =>
  Array.from(new Set(rows.value.map((r) => r.tipo))).sort(),
);

const linguaItems = computed(() => {
  const tags = new Set<string>(TEMPLATE_LOCALES.map((l) => l.tag));
  rows.value.forEach((r) => tags.add(r.lingua));
  return Array.from(tags).map((tag) => ({
    value: tag,
    title: localeName(tag),
  }));
});

/** Dueños presentes en el listado: las base primero, luego cada partner. */
const ownerItems = computed(() => {
  const ids = Array.from(new Set(rows.value.map((r) => r.id_anagrafica))).sort(
    (a, b) => a - b,
  );
  return ids.map((id) => ({
    value: id,
    title:
      id === 1
        ? t("email_templates.owner_base")
        : ownerNames.value[id] || `#${id}`,
  }));
});

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return rows.value.filter((r) => {
    if (tipoFilter.value && r.tipo !== tipoFilter.value) return false;
    if (linguaFilter.value && r.lingua !== linguaFilter.value) return false;
    if (statusFilter.value === "open" && r.status === "archived") return false;
    if (
      statusFilter.value !== "open" &&
      statusFilter.value !== "all" &&
      r.status !== statusFilter.value
    )
      return false;
    if (ownerFilter.value !== null && r.id_anagrafica !== ownerFilter.value)
      return false;
    if (!q) return true;
    return (
      r.tipo.toLowerCase().includes(q) ||
      (r.descriz ?? "").toLowerCase().includes(q) ||
      (r.oggetto ?? "").toLowerCase().includes(q)
    );
  });
});

const listSource = useClientSideListSource(filtered, {
  loading,
  initialPerPage: 25,
});

const headers = computed<DataTableHeader[]>(() => [
  {
    key: "tipo",
    title: t("email_templates.tipo"),
    width: 110,
    sortable: false,
  },
  {
    key: "lingua",
    title: t("email_templates.lingua"),
    width: 90,
    sortable: false,
  },
  {
    key: "owner",
    title: t("email_templates.owner"),
    width: 150,
    sortable: false,
  },
  { key: "descriz", title: t("email_templates.descriz"), sortable: false },
  { key: "oggetto", title: t("email_templates.oggetto"), sortable: false },
  {
    key: "status",
    title: t("email_templates.status"),
    width: 110,
    sortable: false,
  },
  {
    key: "engine",
    title: t("email_templates.engine"),
    width: 110,
    sortable: false,
  },
  {
    key: "channel",
    title: t("email_templates.channel"),
    width: 90,
    sortable: false,
  },
  { key: "actions", title: "", width: 130, sortable: false },
]);

/** Las filas del listado vuelven tipadas como genéricas; se recupera la plantilla. */
function tpl(item: unknown): Row {
  return item as Row;
}

/**
 * ¿El usuario puede modificar esta fila? Lo decide el API (`can_write`): TMWE
 * todas, un partner solo las suyas; las base las ve y las duplica pero no las
 * edita. Aquí solo se refleja para no ofrecer acciones que darían 404.
 */
function canModify(row: Row): boolean {
  return row.can_write;
}

function actionsFor(row: Row): RowAction[] {
  const editable = canModify(row);
  return [
    {
      key: "edit",
      title: editable ? t("common.edit") : t("email_templates.view"),
      icon: editable ? mdiPencil : mdiEyeOutline,
      onClick: () => openEdit(row.id),
    },
    {
      key: "publish",
      title: t("email_templates.publish"),
      icon: mdiPublish,
      hidden: !editable || row.status === "active",
      onClick: () => askPublish(row),
    },
    {
      key: "clone",
      // Es la vía natural para crear una especialización: se parte de la
      // plantilla base (o de la de otro partner) en vez de copiar el HTML a
      // mano. El editor se abre relleno y sin id, así que guardar CREA.
      title: t("email_templates.clone"),
      icon: mdiContentCopy,
      onClick: () => openClone(row),
    },
    {
      key: "archive",
      title: t("email_templates.archive"),
      icon: mdiArchiveArrowDownOutline,
      color: "error",
      hidden: !editable || row.status === "archived",
      onClick: () => askArchive(row),
    },
  ];
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    // Se piden todas (también archivadas) y se filtra en pantalla: así cambiar
    // el filtro de estado no vuelve a llamar al API.
    const list = await emailTemplatesService.list();
    rows.value = list.map((r) => ({ ...r, engine: detectEngine(r) }));
    if (isTmwe.value) void loadOwnerNames();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}

/**
 * Resuelve la razón social de cada partner con plantillas propias.
 *
 * Es cosmético: si falla, la tabla muestra `#<id>` y todo lo demás sigue
 * funcionando. Por eso no toca `error` ni bloquea la carga.
 */
async function loadOwnerNames(): Promise<void> {
  const ids = Array.from(
    new Set(rows.value.map((r) => r.id_anagrafica)),
  ).filter((id) => id > 1 && !ownerNames.value[id]);

  await Promise.all(
    ids.map(async (id) => {
      try {
        const a = await anagraficaService.getById(id);
        if (a?.rag_soc) ownerNames.value[id] = a.rag_soc;
      } catch {
        /* se queda el #id */
      }
    }),
  );
}

function openCreate(): void {
  editingId.value = null;
  cloneFrom.value = null;
  editorOpen.value = true;
}

/**
 * Duplicar: abre el editor con el contenido de `row` pero SIN id, de modo que
 * al guardar se cree una plantilla nueva. Es el camino para especializar una
 * base para un partner sin copiar el HTML a mano.
 */
function openClone(row: Row): void {
  editingId.value = null;
  cloneFrom.value = row.id;
  editorOpen.value = true;
}

function openEdit(id: number): void {
  editingId.value = id;
  cloneFrom.value = null;
  editorOpen.value = true;
}

async function askPublish(row: Row): Promise<void> {
  const ok = await confirm.ask({
    title: t("email_templates.publish_title"),
    message: t("email_templates.publish_confirm", {
      tipo: row.tipo,
      lingua: localeName(row.lingua),
    }),
    confirmLabel: t("email_templates.publish"),
  });
  if (!ok) return;

  try {
    await emailTemplatesService.publish(row.id);
    toast.success(t("email_templates.published"));
    await load();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  }
}

async function askArchive(row: Row): Promise<void> {
  const ok = await confirm.ask({
    title: t("email_templates.archive_title"),
    message: t(
      row.status === "active"
        ? "email_templates.archive_confirm_active"
        : "email_templates.archive_confirm",
      { tipo: row.tipo, lingua: localeName(row.lingua) },
    ),
    variant: "danger",
    confirmLabel: t("email_templates.archive"),
  });
  if (!ok) return;

  try {
    await emailTemplatesService.archive(row.id);
    toast.success(t("email_templates.archived"));
    await load();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  }
}

function onSaved(): void {
  void load();
}

onMounted(load);
</script>

<style scoped>
.et-subject {
  display: inline-block;
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
.et-channels {
  display: inline-flex;
  gap: 6px;
  font-size: 15px;
  opacity: 0.75;
}
</style>
