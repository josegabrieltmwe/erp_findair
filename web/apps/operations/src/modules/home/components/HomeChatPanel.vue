<template>
  <!--
    «Chats sin leer»: las expediciones con un mensaje nuevo, con quién lo escribió, cuándo
    y el principio del texto. Equivale a las casillas de chat de la home del legacy
    (SpedyECh / SpedyCh) pero con el mensaje a la vista. Si no hay nada pendiente no se
    muestra. Los filtros son los del contador de la barra superior, así que ambos coinciden.
  -->
  <section class="home-chat" :class="{ 'home-chat--empty': !items.length }" data-testid="home-chat-panel">
    <header class="home-chat__head">
      <v-icon icon="mdi-message-text-outline" size="18" :color="items.length ? 'error' : 'grey'" data-testid="home-chat-icon" />
      <h2 class="home-chat__title">{{ t('home.chat.title') }}</h2>
      <span v-if="items.length" class="home-chat__count" data-testid="home-chat-total">{{ total }}</span>
      <span v-else-if="loaded" class="home-chat__none" data-testid="home-chat-empty">{{ t('home.chat.empty') }}</span>
      <v-spacer />
      <v-btn
        v-if="items.length"
        size="x-small"
        variant="text"
        prepend-icon="mdi-check-all"
        :loading="busy === 'all'"
        data-testid="home-chat-read-all"
        @click="markAll"
      >
        {{ t('home.chat.mark_all') }}
      </v-btn>
      <router-link class="home-chat__all" to="/shipment/list?chat_unread=1">{{ t('home.chat.express_list') }}</router-link>
      <router-link class="home-chat__all" to="/cargo/list?chat_unread=1">{{ t('home.chat.cargo_list') }}</router-link>
    </header>

    <ul v-if="items.length" class="home-chat__list">
      <li v-for="it in items" :key="`${it.type}-${it.shipment_id}`" class="home-chat__item">
        <router-link class="home-chat__row" :to="detailLink(it)" data-testid="home-chat-row">
          <v-icon :icon="it.type === 'cargo' ? 'mdi-airplane' : 'mdi-truck-fast-outline'" size="18" />
          <span class="home-chat__ship">
            {{ it.type === 'cargo' ? t('home.chat.cargo') : t('home.chat.express') }} #{{ it.shipment_id }}
          </span>
          <span class="home-chat__who">{{ [it.customer, it.sender].filter(Boolean).join(' · ') }}</span>
          <span class="home-chat__preview">{{ it.preview }}</span>
          <time class="home-chat__time">{{ formatTime(it.sent_at) }}</time>
        </router-link>
        <v-btn
          icon="mdi-check"
          size="x-small"
          variant="text"
          :title="t('home.chat.mark_read')"
          :aria-label="t('home.chat.mark_read')"
          :loading="busy === key(it)"
          data-testid="home-chat-read"
          @click="markRead(it)"
        />
      </li>
    </ul>
    <p v-if="total > items.length" class="home-chat__more">{{ t('home.chat.more', { count: total - items.length }) }}</p>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { chatService } from '@shared/services/chat.service';

interface UnreadChatItem {
  type: 'express' | 'cargo';
  shipment_id: number;
  customer: string;
  sender: string;
  /** "YYYY-MM-DD HH:MM:SS" (hora del servidor). */
  sent_at: string;
  preview: string;
  /** Mensajes sin leer de la expedición para el rol del usuario (los marca el botón). */
  message_ids: number[];
}

const { t, locale } = useI18n();
const items = ref<UnreadChatItem[]>([]);
const total = ref(0);
const loaded = ref(false);
const busy = ref<string | null>(null);
let timer: number | null = null;

/** Cada cuánto se vuelve a pedir la lista mientras la pestaña está a la vista. */
const POLL_MS = 45_000;

function detailLink(it: UnreadChatItem): string {
  return it.type === 'cargo' ? `/cargo/${it.shipment_id}` : `/shipment/${it.shipment_id}`;
}

const key = (it: UnreadChatItem): string => `${it.type}-${it.shipment_id}`;

/** Marca como leídos los mensajes de una expedición y la quita de la lista al instante. */
async function markRead(it: UnreadChatItem): Promise<void> {
  if (busy.value) return;
  busy.value = key(it);
  try {
    await chatService.markRead(it.shipment_id, it.message_ids, it.type);
    items.value = items.value.filter((x) => key(x) !== key(it));
    total.value = Math.max(0, total.value - 1);
  } catch {
    // Si falla se queda en la lista; el siguiente refresco lo confirma.
  } finally {
    busy.value = null;
  }
}

async function markAll(): Promise<void> {
  if (busy.value) return;
  busy.value = 'all';
  try {
    for (const it of [...items.value]) await chatService.markRead(it.shipment_id, it.message_ids, it.type);
  } catch {
    // Parcial: el refresco de abajo deja solo lo que siga pendiente.
  } finally {
    busy.value = null;
    await load();
  }
}

function formatTime(sentAt: string): string {
  const d = new Date(sentAt.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return sentAt;
  const sameDay = d.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(String(locale.value), sameDay
    ? { hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
}

async function load(): Promise<void> {
  if (document.hidden) return;
  try {
    const r = await fetch('/bff/v1/web_chat_unread_list?limit=10', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!r.ok) return;
    const body = await r.json();
    const data = body?.data ?? body;
    items.value = Array.isArray(data?.items) ? data.items : [];
    total.value = Number(data?.total ?? items.value.length);
    loaded.value = true;
  } catch {
    // Sin red: se queda la última lista.
  }
}

function onVisible(): void {
  if (!document.hidden) void load();
}

onMounted(() => {
  void load();
  timer = window.setInterval(() => { void load(); }, POLL_MS);
  document.addEventListener('visibilitychange', onVisible);
});

onBeforeUnmount(() => {
  if (timer !== null) window.clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisible);
});
</script>

<style scoped lang="scss">
.home-chat { border: 1px solid rgb(var(--v-theme-error), 0.4); border-radius: 8px; padding: 10px 12px; background: rgb(var(--v-theme-error), 0.05); }
.home-chat__head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.home-chat__title { font-size: 0.95rem; font-weight: 600; margin: 0; }
.home-chat__count { background: rgb(var(--v-theme-error)); color: #fff; border-radius: 10px; padding: 0 8px; font-size: 0.78rem; font-weight: 600; }
.home-chat__all { font-size: 0.8rem; text-decoration: none; }
.home-chat--empty { border-color: rgb(var(--v-theme-on-surface), 0.12); background: transparent; }
.home-chat--empty .home-chat__title { opacity: 0.6; }
.home-chat__none { font-size: 0.8rem; opacity: 0.6; }
.home-chat__item { display: flex; align-items: center; gap: 4px; }
.home-chat__item .home-chat__row { flex: 1; min-width: 0; }
.home-chat__list { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.home-chat__row { display: grid; grid-template-columns: 18px 130px minmax(120px, 0.8fr) minmax(0, 2fr) auto; gap: 10px; align-items: center; padding: 6px 4px; border-radius: 6px; color: inherit; text-decoration: none; font-size: 0.85rem; }
.home-chat__row:hover { background: rgb(var(--v-theme-on-surface), 0.06); }
.home-chat__ship { font-weight: 600; }
.home-chat__who, .home-chat__preview { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.home-chat__who { opacity: 0.75; }
.home-chat__time { font-size: 0.78rem; opacity: 0.7; }
.home-chat__more { margin: 6px 0 0; font-size: 0.78rem; opacity: 0.7; }
@media (max-width: 760px) {
  .home-chat__row { grid-template-columns: 18px 1fr auto; }
  .home-chat__who, .home-chat__preview { grid-column: 2 / -1; }
}
</style>
