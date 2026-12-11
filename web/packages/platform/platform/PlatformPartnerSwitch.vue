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
  <div v-if="partners.length > 0" class="pps">
    <v-icon icon="mdi-account-switch-outline" size="18" class="pps-icon" />
    <v-autocomplete
      :model-value="activeId"
      :items="partners"
      item-title="rag_soc"
      item-value="id"
      :loading="switching"
      :disabled="switching"
      density="compact"
      variant="solo-filled"
      flat
      hide-details
      :menu-props="{ maxHeight: 420 }"
      class="pps-select"
      :aria-label="t('platform.partner_switch.label')"
      @update:model-value="onPick"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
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

// One-way :model-value + explicit handler (project rule for Vuetify remote
// autocompletes): never bind return-object; act on the chosen id.
async function onPick(idp: number | null): Promise<void> {
  if (idp == null || switching.value) return;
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
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.pps-icon {
  color: rgb(var(--v-theme-on-surface-variant));
}
.pps-select {
  width: 220px;
  min-width: 160px;
  font-size: 13px;
}
@media (max-width: 900px) {
  .pps-select { width: 150px; }
}
@media (max-width: 720px) {
  .pps { display: none; }
}
</style>
