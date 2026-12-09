<template>
  <div>
    <CmSectionHeader
      :title="t('fornitori_accnt.title')"
      :subtitle="t('fornitori_accnt.subtitle')"
    />

    <v-card class="pa-4 mb-4" variant="outlined">
      <CmAnagraficaAutocomplete
        v-model="idAnagrafica"
        :label="t('fornitori_accnt.search_partner')"
      />
    </v-card>

    <FornitoriAccntPartnerTab v-if="idAnagrafica" :id-anagrafica="idAnagrafica" />
    <CmEmptyState v-else :icon="mdiTruckFast" :title="t('fornitori_accnt.select_partner_hint')" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { mdiTruckFast } from '@mdi/js';
import CmSectionHeader from '../../anagrafiche/components/CmSectionHeader.vue';
import CmEmptyState from '../../anagrafiche/components/CmEmptyState.vue';
import CmAnagraficaAutocomplete from '../../listini/components/CmAnagraficaAutocomplete.vue';
import FornitoriAccntPartnerTab from './FornitoriAccntPartnerTab.vue';

/**
 * Pantalla de Settings (admin_only incondicional, igual que el backend):
 * reutiliza FornitoriAccntPartnerTab (ya usado en la ficha de anagrafica,
 * /anagrafica/:id/courier) con un buscador de partner/cliente delante, en
 * vez de duplicar el CRUD — mismo patron que PartnerSmtpPage/B2bPage.
 */
const { t } = useI18n();
const idAnagrafica = ref<number | null>(null);
</script>
