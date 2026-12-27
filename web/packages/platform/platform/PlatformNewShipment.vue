<template>
  <!-- Acceso global "Nueva expedición" — visible en la topbar de todas las SPAs
       que montan PlatformTopBar. Un botón con menú (Cargo / Courier) que navega
       a las páginas /new existentes (window.location, porque cada SPA es un
       bundle servido en su propia ruta base). No duplica lógica de creación:
       reutiliza CargoNewPage / ShipmentNewPage. -->
  <v-menu location="bottom end" offset="6">
    <template #activator="{ props: menuProps }">
      <button
        type="button"
        class="ptb-newbtn"
        :title="t('platform.new_shipment.title')"
        v-bind="menuProps"
      >
        <v-icon icon="mdi-plus" size="18" />
        <span class="ptb-newbtn__label">{{ t('platform.new_shipment.title') }}</span>
      </button>
    </template>

    <v-list density="compact" min-width="200">
      <v-list-subheader>{{ t('platform.new_shipment.subheader') }}</v-list-subheader>
      <v-list-item prepend-icon="mdi-airplane" @click="go('cargo')">
        <v-list-item-title>{{ t('platform.new_shipment.cargo') }}</v-list-item-title>
      </v-list-item>
      <v-list-item prepend-icon="mdi-truck-fast" @click="go('courier')">
        <v-list-item-title>{{ t('platform.new_shipment.courier') }}</v-list-item-title>
      </v-list-item>

      <!-- F9 — el menú era solo de expediciones; el operario también da de alta
           clientes. Solo se listan acciones cuyo destino EXISTE de verdad
           (`anagrafica-create` → /clients/new). La recogida abre el alta del
           listado de recogidas (`?new=1`). -->
      <v-list-item v-if="canPickup" prepend-icon="mdi-truck-check" data-testid="new-pickup" @click="go('pickup')">
        <v-list-item-title>{{ t('platform.new_shipment.pickup') }}</v-list-item-title>
      </v-list-item>
      <v-divider class="my-1" />
      <v-list-item prepend-icon="mdi-account-plus" @click="go('client')">
        <v-list-item-title>{{ t('platform.new_shipment.client') }}</v-list-item-title>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { isNavEntryVisible } from './navCatalog';
import { useNavRole } from './useNavRole';
import { useAccess } from '../composables/useAccess';

const { t } = useI18n();
const router = useRouter();

// Misma regla que la entrada «Recogidas» del menú lateral.
const { isAdmin, load } = useNavRole();
const { access } = useAccess();
const canPickup = computed(() => isNavEntryVisible({ scopes: ['pickups:read'] }, isAdmin.value, access.value));
onMounted(() => void load());

type NewType = 'cargo' | 'courier' | 'pickup' | 'client';

// URL de página (apps viejas) por tipo.
const PATHS: Record<NewType, string> = {
  cargo: '/cargo/new',
  courier: '/shipment/new',
  pickup: '/pickup/list?new=1',
  client: '/clients/new',
};

// Ruta interna equivalente (existe cuando este componente vive dentro de la
// SPA unificada `operations`, que registra `cargo-new` / `shipment-new` /
// `anagrafica-create`). OJO: la ruta de alta de cliente se llama
// `anagrafica-create`, NO `anagrafica-new`.
const ROUTE_NAME: Record<NewType, string> = {
  cargo: 'cargo-new',
  courier: 'shipment-new',
  pickup: 'pickup-list',
  client: 'anagrafica-create',
};

function go(type: NewType): void {
  // Si estamos dentro de una SPA que YA tiene la ruta interna (operations),
  // navegamos por el router (sin recarga). Si no existe (apps viejas, cada
  // dominio en su bundle), caemos a la navegación de navegador real.
  const name = ROUTE_NAME[type];
  if (router && router.hasRoute(name)) {
    void router.push(type === 'pickup' ? { name, query: { new: '1' } } : { name });
    return;
  }
  window.location.assign(PATHS[type]);
}
</script>

<style scoped lang="scss">
.ptb-newbtn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px 0 10px;
  border-radius: 8px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: none;
  /* La barra alta va en una sola linea: el tasto no se parte ni se encoge. */
  white-space: nowrap;
  flex-shrink: 0;
  transition: filter 0.15s ease;

  &:hover {
    filter: brightness(1.08);
  }
}

/* Por debajo de 1200 px se muestra solo el icono (+): a 1030 px el texto partia el tasto en dos lineas. El titulo
   del boton sigue diciendo que hace. */
@media (max-width: 1199px) {
  .ptb-newbtn__label {
    display: none;
  }
  .ptb-newbtn {
    padding: 0 8px;
  }
}
</style>
