<template>
  <!--
    Conectados ahora (presencia), dentro del menú del usuario. Solo personal TMWE (el API es `admin_only`). Se pide al
    abrir el menú; si la presencia está apagada o el API no responde, no se pinta nada.
  -->
  <div v-if="enabled" class="pon" data-testid="online-users">
    <button type="button" class="pon-head" :aria-expanded="expanded" @click="expanded = !expanded">
      <v-icon icon="mdi-account-multiple-outline" size="16" />
      <span class="pon-title">{{ t('platform.online.title', { n: users.length }) }}</span>
      <v-icon :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'" size="16" />
    </button>
    <div v-if="expanded" class="pon-list">
      <template v-for="group in groups" :key="group.key">
        <div class="pon-group">{{ t(`platform.online.${group.key}`) }}</div>
        <div v-for="u in group.users" :key="u.user_id" class="pon-user">
          <span class="pon-dot" :class="`pon-dot--${u.state}`" />
          <span class="pon-name">{{ u.user_name || `#${u.user_id}` }}</span>
          <span class="pon-state">{{ t(`platform.online.${u.state === 'online' ? 'now' : 'away'}`) }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

interface OnlineUser {
  user_id: number;
  user_name?: string | null;
  id_anagrafica: number | null;
  state: 'online' | 'away';
}

const { t } = useI18n();
const enabled = ref(false);
const expanded = ref(false);
const users = ref<OnlineUser[]>([]);

const groups = computed(() =>
  [
    { key: 'staff', users: users.value.filter((u) => u.id_anagrafica === 1) },
    { key: 'clients', users: users.value.filter((u) => u.id_anagrafica !== 1) },
  ].filter((g) => g.users.length > 0),
);

onMounted(async () => {
  try {
    const r = await fetch('/bff/v1/web_presence_online', {
      credentials: 'include',
      // Consulta de fondo: no abre el aviso «Procesando…».
      headers: { Accept: 'application/json', 'X-Busy': 'off' },
    });
    if (!r.ok) return;
    const body = await r.json();
    const data = body?.data ?? body;
    if (data?.enabled !== true) return;
    users.value = Array.isArray(data.users) ? data.users : [];
    enabled.value = true;
  } catch {
    /* sin lista: el menú funciona igual */
  }
});
</script>

<style scoped>
.pon-head {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  font: inherit;
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface));
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
}
.pon-head:hover {
  background: rgb(var(--v-theme-surface-variant));
}
.pon-title,
.pon-name {
  flex: 1;
}
.pon-list {
  max-height: 240px;
  overflow-y: auto;
  padding: 0 14px 4px 38px;
}
.pon-group {
  padding: 6px 0 2px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgb(var(--v-theme-on-surface-variant));
}
.pon-user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
  font-size: 12.5px;
}
.pon-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.pon-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgb(var(--v-theme-warning));
}
.pon-dot--online {
  background: rgb(var(--v-theme-success));
}
.pon-state {
  font-size: 11px;
  color: rgb(var(--v-theme-on-surface-variant));
}
</style>
