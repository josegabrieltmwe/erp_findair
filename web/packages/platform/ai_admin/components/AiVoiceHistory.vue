<template>
  <section>
    <h3 class="text-subtitle-1 mb-2">{{ t("ai_admin.voice.history") }}</h3>

    <v-row dense>
      <v-col cols="6" md="3">
        <v-text-field
          v-model="filters.from"
          type="date"
          :label="t('ai_admin.voice.from')"
          density="compact"
          variant="outlined"
          hide-details
        />
      </v-col>
      <v-col cols="6" md="3">
        <v-text-field
          v-model="filters.to"
          type="date"
          :label="t('ai_admin.voice.to')"
          density="compact"
          variant="outlined"
          hide-details
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-select
          v-model="filters.user_id"
          :items="people.users"
          :item-title="name"
          item-value="id"
          :label="t('ai_admin.voice.user')"
          clearable
          density="compact"
          variant="outlined"
          hide-details
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-select
          v-model="filters.partner_id"
          :items="people.partners"
          :item-title="name"
          item-value="id"
          :label="t('ai_admin.voice.partner')"
          clearable
          density="compact"
          variant="outlined"
          hide-details
        />
      </v-col>
    </v-row>

    <v-checkbox
      v-model="filters.preserved"
      :label="t('ai_admin.voice.preserved_only')"
      density="compact"
      hide-details
    />

    <v-alert v-if="error" type="error" variant="tonal" class="my-2">{{
      error
    }}</v-alert>
    <p v-else-if="!items.length && !loading" class="text-body-2 my-2">
      {{ t("ai_admin.voice.empty") }}
    </p>

    <v-table v-if="items.length" density="compact" class="my-2">
      <thead>
        <tr>
          <th>{{ t("ai_admin.voice.started") }}</th>
          <th>{{ t("ai_admin.voice.user") }}</th>
          <th>{{ t("ai_admin.voice.partner") }}</th>
          <th class="text-right">{{ t("ai_admin.voice.duration") }}</th>
          <th>{{ t("ai_admin.voice.transcript") }}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in items" :key="c.id">
          <td>{{ when(c.started_at) }}</td>
          <td>{{ c.user_name || c.user_id }}<div v-if="c.actor_name" class="text-caption text-warning">{{ t('ai_admin.audit.acting', { name: c.actor_name }) }}</div></td>
          <td>
            {{
              c.partner_id === null ? "TMWE" : c.partner_name || c.partner_id
            }}
          </td>
          <td class="text-right">
            {{ c.seconds === null ? "—" : voiceMinutes(c.seconds) }}
          </td>
          <td>
            {{ t("ai_admin.voice.transcript_" + c.transcript) }}
            <v-chip v-if="c.preserved" size="x-small" color="info" class="ml-1">
              {{ t("ai_admin.voice.preserved") }}
            </v-chip>
          </td>
          <td class="text-right">
            <v-btn
              v-if="c.messages"
              size="small"
              variant="tonal"
              :data-testid="'voice-read-' + c.id"
              @click="open(c.id)"
            >
              {{ t("ai_admin.voice.view") }}
            </v-btn>
            <v-btn
              v-if="canManage && c.transcript !== 'none' && c.transcript !== 'deleted'"
              size="small"
              variant="text"
              class="ml-1"
              :loading="marking === c.id"
              :data-testid="'voice-preserve-' + c.id"
              @click="c.preserved ? (releasing = c.id) : keep(c.id, true)"
            >
              {{ t(c.preserved ? "ai_admin.voice.release" : "ai_admin.voice.preserve") }}
            </v-btn>
            <v-btn
              v-if="canManage && !c.preserved && c.messages && c.transcript !== 'listening'"
              size="small"
              variant="text"
              color="error"
              class="ml-1"
              :data-testid="'voice-erase-' + c.id"
              @click="pending = c.id"
            >
              {{ t("ai_admin.voice.erase") }}
            </v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>

    <v-btn v-if="more" variant="tonal" :loading="loading" @click="load(true)">{{
      t("ai_admin.voice.more")
    }}</v-btn>

    <v-dialog
      :model-value="pending !== null"
      max-width="460"
      @update:model-value="pending = null"
    >
      <v-card>
        <v-card-text>{{ t("ai_admin.voice.erase_confirm") }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="pending = null">{{
            t("ai_admin.voice.close")
          }}</v-btn>
          <v-btn
            color="error"
            variant="flat"
            :loading="erasing"
            data-testid="voice-erase-confirm"
            @click="erase"
          >
            {{ t("ai_admin.voice.erase") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      :model-value="releasing !== null"
      max-width="460"
      @update:model-value="releasing = null"
    >
      <v-card>
        <v-card-text>{{ t("ai_admin.voice.release_confirm") }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="releasing = null">{{
            t("ai_admin.voice.close")
          }}</v-btn>
          <v-btn
            color="error"
            variant="flat"
            data-testid="voice-release-confirm"
            @click="keep(releasing!, false)"
          >
            {{ t("ai_admin.voice.release") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="dialog" max-width="720" scrollable>
      <v-card>
        <v-card-title>{{ t("ai_admin.voice.transcript") }}</v-card-title>
        <v-card-text>
          <p
            v-for="(m, i) in messages"
            :key="i"
            class="mb-3"
            style="white-space: pre-wrap"
          >
            <strong
              >{{
                t(
                  m.role === "user"
                    ? "ai_admin.voice.person"
                    : "ai_admin.voice.assistant",
                )
              }}:</strong
            >
            {{ m.content }}
          </p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dialog = false">{{
            t("ai_admin.voice.close")
          }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useToastStore } from "../../anagrafiche/stores/toast.store";
import {
  aiVoiceService,
  voiceMinutes,
  type AiVoiceConversation,
  type AiVoiceHistory,
  type AiVoiceHistoryFilters,
  type AiVoiceMessage,
} from "../services/aiVoice.service";
import { errorMessage } from "../format";

const { t, locale } = useI18n();
const toast = useToastStore();

const filters = reactive<AiVoiceHistoryFilters>({
  from: "",
  to: "",
  user_id: null,
  partner_id: null,
  preserved: false,
});
const canManage = ref(false);
const releasing = ref<number | null>(null);
const marking = ref<number | null>(null);
const items = ref<AiVoiceConversation[]>([]);
const people = ref<Pick<AiVoiceHistory, "users" | "partners">>({
  users: [],
  partners: [],
});
const more = ref(false);
const loading = ref(false);
const error = ref<string | null>(null);
const dialog = ref(false);
const messages = ref<AiVoiceMessage[]>([]);

const name = (p: { id: number; name: string | null }) => p.name || String(p.id);
const when = (iso: string) => new Date(iso).toLocaleString(locale.value);

// Solo vale la última petición: cambiar un filtro no debe mezclar resultados.
let latest = 0;
async function load(append = false) {
  const mine = ++latest;
  loading.value = true;
  error.value = null;
  try {
    const page = await aiVoiceService.history(
      filters,
      append ? items.value.length : 0,
    );
    if (mine !== latest) return;
    items.value = append ? [...items.value, ...page.items] : page.items;
    people.value = { users: page.users, partners: page.partners };
    more.value = page.more;
    canManage.value = page.can_manage;
  } catch (e) {
    if (mine === latest) error.value = errorMessage(e);
  } finally {
    if (mine === latest) loading.value = false;
  }
}

const pending = ref<number | null>(null);
const erasing = ref(false);

async function erase() {
  if (pending.value === null) return;
  erasing.value = true;
  try {
    await aiVoiceService.erase(pending.value);
    pending.value = null;
    await load();
  } catch (e) {
    toast.error(errorMessage(e));
  } finally {
    erasing.value = false;
  }
}

async function keep(id: number, value: boolean) {
  releasing.value = null;
  marking.value = id;
  try {
    await aiVoiceService.preserve(id, value);
    await load();
  } catch (e) {
    toast.error(errorMessage(e));
  } finally {
    marking.value = null;
  }
}

async function open(id: number) {
  try {
    messages.value = (await aiVoiceService.conversation(id)).messages;
    dialog.value = true;
  } catch (e) {
    toast.error(errorMessage(e));
  }
}

watch(filters, () => load());
onMounted(() => load());
</script>
