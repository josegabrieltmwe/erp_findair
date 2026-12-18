<template>
  <!--
    «Chats sin leer»: las expediciones con un mensaje nuevo, con quién lo escribió, cuándo
    y el principio del texto. Equivale a las casillas de chat de la home del legacy
    (SpedyECh / SpedyCh) pero con el mensaje a la vista. Si no hay nada pendiente no se
    muestra. Los filtros son los del contador de la barra superior, así que ambos coinciden.
  -->
  <section v-if="items.length" class="home-chat" data-testid="home-chat-panel">
    <header class="home-chat__head">
      <v-icon icon="mdi-message-text-outline" size="18" color="error" />
      <h2 class="home-chat__title">{{ t('home.chat.title') }}</h2>
      <span class="home-chat__count" data-testid="home-chat-total">{{ total }}</span>
      <v-spacer />
      <router-link class="home-chat__all" to="/shipment/list?chat_unread=1">{{ t('home.chat.express_list') }}</router-link>
      <router-link class="home-chat__all" to="/cargo/list?chat_unread=1">{{ t('home.chat.cargo_list') }}</router-link>
    </header>

    <ul class="home-chat__list">
      <li v-for="it in items" :key="`${it.type}-${it.shipment_id}`">
        <router-link class="home-chat__row" :to="detailLink(it)" data-testid="home-chat-row">
          <v-icon :icon="it.type === 'cargo' ? 'mdi-airplane' : 'mdi-truck-fast-outline'" size="18" />
          <span class="home-chat__ship">
            {{ it.type === 'cargo' ? t('home.chat.cargo') : t('home.chat.express') }} #{{ it.shipment_id }}
          </span>
          <span class="home-chat__who">{{ [it.customer, it.sender].filter(Boolean).join(' · ') }}</span>
          <span class="home-chat__preview">{{ it.preview }}</span>
          <time class="home-chat__time">{{ formatTime(it.sent_at) }}</time>
        </router-link>
      </li>
    </ul>
    <p v-if="total > items.length" class="home-chat__more">{{ t('home.chat.more', { count: total - items.length }) }}</p>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

interface UnreadChatItem {
  type: 'express' | 'cargo';
  shipment_id: number;
  customer: string;
  sender: string;
  /** "YYYY-MM-DD HH:MM:SS" (hora del servidor). */
  sent_at: string;
  preview: string;
}

const { t, locale } = useI18n();
const items = ref<UnreadChatItem[]>([]);
const total = ref(0);
let timer: number | null = null;

/** Cada cuánto se vuelve a pedir la lista mientras la pestaña está a la vista. */
const POLL_MS = 45_000;

function detailLink(it: UnreadChatItem): string {
  return it.type === 'cargo' ? `/cargo/${it.shipment_id}` : `/shipment/${it.shipment_id}`;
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
