<template>
  <div class="service-credentials-page">
    <CmSectionHeader
      :title="t('service_credentials.title')"
      :subtitle="t('service_credentials.subtitle')"
    />

    <v-card class="pa-4 mb-4 flex-grow-0 flex-shrink-0" variant="outlined">
      <CmAnagraficaAutocomplete
        v-model="idAnagrafica"
        :label="t('service_credentials.search_partner')"
        clearable
      />
      <div class="text-caption mt-2">{{ t('service_credentials.search_partner_hint') }}</div>
    </v-card>

    <ServiceCredentialsPartnerTab :key="idAnagrafica ?? 0" :id-anagrafica="idAnagrafica ?? 0" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import CmSectionHeader from '../../anagrafiche/components/CmSectionHeader.vue';
import CmAnagraficaAutocomplete from '../../listini/components/CmAnagraficaAutocomplete.vue';
import ServiceCredentialsPartnerTab from './ServiceCredentialsPartnerTab.vue';

/**
 * Pantalla de Ajustes (admin_only, igual que el backend api_admin_service_credentials): reutiliza
 * ServiceCredentialsPartnerTab con un buscador de partner delante. Sin partner seleccionado muestra las
 * credenciales compartidas de la casa (id_partner 0); con partner, las suyas, con el interruptor casa/partner.
 * Mismo patrón que FornitoriAccntPage.
 */
const { t } = useI18n();
const idAnagrafica = ref<number | null>(null);
</script>

<style scoped>
/* Cadena flex entre `.dsh-main` (DashboardShell) y el listado, igual que FornitoriAccntPage. */
.service-credentials-page {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
</style>
