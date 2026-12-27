<template>
  <!--
    Partner switch (impersonation) — super-admin only. Modern counterpart of
    the legacy <select id="partner_switch">. Renders ONLY when the backend
    returns a partner list (which it does exclusively for the TMWE super-admin
    real anagrafica == 1); for everyone else the list is empty and this
    component renders nothing.

    On pick, POST /bff/impersonation { partner_id } then hard-reload the page so every
    server-side filter re-applies with the new effective anagrafica — same
    behaviour as the legacy Partner_switch() (window.location reload).
  -->
  <v-menu v-if="partners.length > 0" v-model="open" location="bottom start" offset="6" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <button
        type="button"
        class="pps"
        :class="{ 'pps--other': other }"
        :title="`${t('platform.partner_switch.label')}: ${active?.rag_soc ?? 'TMWE'}`"
        :aria-label="t('platform.partner_switch.label')"
        :disabled="switching"
        data-testid="partner-switch"
        v-bind="menuProps"
      >
        <span v-if="flag(active)" class="pps-flag">{{ flag(active) }}</span>
        <v-icon v-else icon="mdi-account-switch-outline" size="18" />
        <!-- Viendo como un partner: su nombre queda a la vista para no confundirse. -->
        <span v-if="other" class="pps-name" data-testid="partner-switch-name">{{ active?.rag_soc }}</span>
        <v-icon icon="mdi-chevron-down" size="14" />
      </button>
    </template>

    <v-card class="pps-panel">
      <v-text-field
        v-model="query"
        class="pa-2"
        density="compact"
        variant="outlined"
        hide-details
        autofocus
        prepend-inner-icon="mdi-magnify"
        :placeholder="t('platform.partner_switch.search')"
        @keydown.enter="filtered[0] && onPick(filtered[0].id)"
      />
      <v-list density="compact" class="pps-list">
        <v-list-item
          v-for="p in filtered"
          :key="p.id"
          :active="p.id === activeId"
          data-testid="partner-switch-option"
          @click="onPick(p.id)"
        >
          <template #prepend><span class="pps-flag mr-3">{{ flag(p) }}</span></template>
          <v-list-item-title>{{ p.rag_soc }}</v-list-item-title>
        </v-list-item>
        <v-list-item v-if="filtered.length === 0" :title="t('platform.partner_switch.none')" />
      </v-list>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToastStore } from '../anagrafiche/stores/toast.store';
import { isRealTmweUser, isUserImpersonation } from './tmweSession';

interface Partner {
  id: number;
  rag_soc: string;
  id_paese_iso?: string;
}

const { t } = useI18n();
const toast = useToastStore();

const partners = ref<Partner[]>([]);
// activeId reflects the impersonated partner, or 1 (TMWE) when viewing as self.
const activeId = ref<number>(1);
const switching = ref(false);
const open = ref(false);
const query = ref('');

const active = computed(() => partners.value.find((p) => p.id === activeId.value));
const other = computed(() => activeId.value !== 1);
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase();
  return q ? partners.value.filter((p) => p.rag_soc.toLocaleLowerCase().includes(q)) : partners.value;
});
watch(open, (isOpen) => { if (isOpen) query.value = ''; });

/** Bandera (emoji) del país del partner; vacía si no trae un código ISO de dos letras. */
function flag(p: Partner | undefined): string {
  const cc = (p?.id_paese_iso ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '';
  return String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

// El BFF recuerda el partner activo y envía X-Impersonate-Partner-Id al backend (no hay $_SESSION con Bearer).
const ENDPOINT = '/bff/impersonation';

onMounted(async () => {
  // Solo el personal TMWE puede suplantar: para el resto el BFF responde 403
  // y la petición solo ensuciaba la consola. `isTmwe` es el del usuario REAL
  // y sigue a true durante la suplantación (el selector debe seguir ahí para
  // volver a TMWE).
  // Suplantando a un usuario (también TMWE) no se cambia de partner: primero se finaliza la suplantación.
  if (!isRealTmweUser() || isUserImpersonation()) return;
  try {
    const r = await fetch(ENDPOINT, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    // 403 for non-admins → leave partners empty → component stays hidden.
    if (!r.ok) return;
    const body = await r.json();
    const data = body?.data ?? body;
    const list: Partner[] = Array.isArray(data?.partners) ? data.partners : [];
    partners.value = list.map((p) => ({ ...p, id: Number(p.id) }));
    const active = data?.active_partner_id;
    activeId.value = active ? Number(active) : 1;
  } catch {
    /* keep hidden on any error */
  }
});

async function onPick(idp: number): Promise<void> {
  open.value = false;
  if (idp === activeId.value || switching.value) return;
  switching.value = true;
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ partner_id: idp }),
    });
    if (!r.ok) {
      switching.value = false;
      toast.error(t('platform.partner_switch.failed'));
      return;
    }
    // Hard reload so all server-side scope filters re-apply (legacy parity).
    window.location.reload();
  } catch {
    switching.value = false;
    toast.error(t('platform.partner_switch.failed'));
  }
}
</script>

<style scoped lang="scss">
.pps {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 34px;
  padding: 0 8px;
  color: rgb(var(--v-theme-on-surface));
  background: transparent;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 8px;
  cursor: pointer;
}
.pps:hover,
.pps:focus-visible {
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.pps--other {
  background: rgba(var(--v-theme-warning), 0.14);
  border-color: rgb(var(--v-theme-warning));
}
.pps-name {
  max-width: 180px;
  overflow: hidden;
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.pps-flag {
  font-size: 16px;
  line-height: 1;
}
.pps-panel {
  width: 320px;
}
.pps-list {
  max-height: 380px;
  overflow-y: auto;
}
@media (max-width: 900px) {
  .pps-name { max-width: 100px; }
}
@media (max-width: 720px) {
  .pps { display: none; }
}
</style>
