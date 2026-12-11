<template>
  <!--
    Aviso permanente mientras el personal TMWE trabaja COMO otro usuario (suplantación de usuario). Muestra a quién se
    suplanta, el tiempo que queda y el botón para volver al usuario realmente autenticado. Una franja roja fija en el
    borde superior hace que no se pueda olvidar en ninguna pantalla.
    Plan: api/docs/03-diseno/suplantacion_usuario/PLAN.md (D2).
  -->
  <template v-if="info">
    <div class="pib-strip" aria-hidden="true" />
    <div class="pib" role="status" data-testid="user-impersonation-banner">
      <v-icon icon="mdi-incognito" size="18" />
      <span class="pib-text">
        <strong>{{ t('platform.user_impersonation.banner_text', { target: info.target.name }) }}</strong>
        <span class="pib-actor">{{ t('platform.user_impersonation.banner_actor', { actor: actorLabel }) }}</span>
      </span>
      <span class="pib-time" :title="t('platform.user_impersonation.banner_remaining', { time: remaining })">{{ remaining }}</span>
      <v-btn
        size="small"
        variant="flat"
        color="white"
        class="pib-end"
        :loading="ending"
        :disabled="ending"
        data-testid="user-impersonation-end"
        @click="onEnd"
      >
        {{ t('platform.user_impersonation.end_button', { actor: actorLabel }) }}
      </v-btn>
    </div>
  </template>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { IMPERSONATION_NOTICE_KEY } from '@tmwe/shared-frontend/http';
import { useToastStore } from '../anagrafiche/stores/toast.store';
import { userImpersonation } from './tmweSession';
import { endUserImpersonation, formatRemaining } from './userImpersonationApi';

const { t } = useI18n();
const toast = useToastStore();

/** El bootstrap no cambia sin recargar: se lee una vez. */
const info = userImpersonation();
const now = ref(Math.floor(Date.now() / 1000));
const ending = ref(false);
let timer: number | undefined;

const actorLabel = computed(() => info?.actor.name || info?.actor.username || '');
const remaining = computed(() => (info ? formatRemaining(info.expires_at, now.value) : ''));

async function onEnd(): Promise<void> {
  if (ending.value) return;
  ending.value = true;
  if (await endUserImpersonation()) {
    window.location.reload();
    return;
  }
  ending.value = false;
  toast.error(t('platform.user_impersonation.end_failed'));
}

onMounted(() => {
  // Aviso de una suplantación que acabó sola (caducada o revocada) y provocó la recarga.
  try {
    const notice = sessionStorage.getItem(IMPERSONATION_NOTICE_KEY);
    if (notice) {
      sessionStorage.removeItem(IMPERSONATION_NOTICE_KEY);
      toast.warning(t(notice === 'impersonation_revoked' ? 'platform.user_impersonation.ended_revoked' : 'platform.user_impersonation.ended_expired'));
    }
  } catch {
    /* sin sessionStorage: sin aviso */
  }
  if (!info) return;
  timer = window.setInterval(() => {
    now.value = Math.floor(Date.now() / 1000);
    if (now.value >= info.expires_at) {
      window.clearInterval(timer);
      // El BFF ya ha devuelto la sesión al administrador (lo comprueba al leer la sesión): se recarga con aviso.
      try {
        sessionStorage.setItem(IMPERSONATION_NOTICE_KEY, 'impersonation_expired');
      } catch {
        /* sin aviso */
      }
      window.location.reload();
    }
  }, 1000);
});
onBeforeUnmount(() => window.clearInterval(timer));
</script>

<style scoped lang="scss">
.pib-strip {
  position: fixed;
  inset: 0 0 auto 0;
  height: 4px;
  background: #d32f2f;
  z-index: 2400;
  pointer-events: none;
}
.pib {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 6px 3px 10px;
  border-radius: 999px;
  background: #d32f2f;
  color: #fff;
  font-size: 12.5px;
  line-height: 1.2;
  flex-shrink: 1;
  min-width: 0;
}
.pib-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.pib-text strong,
.pib-actor {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pib-actor {
  font-size: 11px;
  opacity: 0.85;
}
.pib-time {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}
.pib-end {
  color: #b71c1c !important;
  font-weight: 700;
  text-transform: none;
}
@media (max-width: 900px) {
  .pib-actor { display: none; }
}
@media (max-width: 720px) {
  .pib-time { display: none; }
}
</style>
