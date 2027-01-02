<template>
  <!--
    Dropdown de cotización de la barra superior del detalle de cargo.

    Por qué vive aquí y no en una card del Overview: pedir precio a las
    aerolíneas y ofertar al cliente son actos de COMUNICACIÓN, no datos de la
    ficha — igual que el chat, los documentos o el histórico, que ya viven en
    esta barra. Una card ocupaba una franja del Overview para mostrar dos
    cifras y dos accesos que el propio modal repite.

    El menú conserva el dato de un vistazo (mejor coste + estado de la oferta)
    y abre el modal en la pestaña correcta, que es lo único que la card
    aportaba de verdad.
  -->
  <v-menu location="bottom end">
    <template #activator="{ props: menuProps }">
      <v-btn
        v-bind="menuProps"
        variant="tonal"
        size="small"
        append-icon="mdi-chevron-down"
        prepend-icon="mdi-message-text-outline"
        class="position-relative"
        data-testid="cargo-comm-menu"
      >
        {{ t("platform.comm.menu") }}
        <!-- Rojo: respuestas de aerolínea sin revisar o mensajes nuevos. Verde: solo hay solicitudes sin contestar. -->
        <span
          v-if="toReviewCount || hasPending || chatUnread > 0"
          class="topbar-iconbtn-dot"
          :style="
            toReviewCount || chatUnread > 0
              ? { background: 'rgb(var(--v-theme-error))' }
              : undefined
          "
        />
      </v-btn>
    </template>

    <v-list density="compact" min-width="300" class="quote-menu">
      <v-list-subheader>{{ t("platform.comm.conversation") }}</v-list-subheader>
      <v-list-item
        prepend-icon="mdi-chat-outline"
        :title="
          chatUnread > 0
            ? t('cargo.header.chat_new', { n: chatUnread }, chatUnread)
            : t('cargo.header.chat')
        "
        data-testid="comm-chat"
        @click="ui.openChat()"
      >
        <template v-if="chatUnread > 0" #append>
          <v-badge :content="chatUnread" color="error" inline />
        </template>
      </v-list-item>
      <v-list-item
        prepend-icon="mdi-account-multiple-outline"
        :title="t('cargo.azioni.partner_visibility')"
        :subtitle="
          sharedPartners ? t('platform.comm.shared_partners') : undefined
        "
        @click="ui.openModal('partners')"
      >
        <template v-if="sharedPartners" #append>
          <v-badge dot color="success" inline />
        </template>
      </v-list-item>

      <v-divider class="my-1" />
      <v-list-subheader>{{ t("cargo.cotizacion.title") }}</v-list-subheader>

      <!-- ── Lado vettori: lo que nos CUESTA ───────────────────────── -->
      <v-list-item
        prepend-icon="mdi-airplane"
        :disabled="!id"
        @click="ui.openCotizacionModal('carriers')"
      >
        <v-list-item-title>
          {{ t("cargo.cotizacion.tab_carriers") }}
        </v-list-item-title>
        <v-list-item-subtitle>
          <template v-if="highlight">
            {{
              highlight.isWinner
                ? t("cargo.offers.summary_winner")
                : t("cargo.offers.summary_best")
            }}
            · {{ highlight.carrier }} · {{ highlight.amount }}
          </template>
          <template v-else>
            {{
              store.total
                ? t("cargo.offers.summary_awaiting", { n: store.total })
                : t("cargo.offers.empty_title")
            }}
          </template>
        </v-list-item-subtitle>
        <template v-if="store.total" #append>
          <v-chip
            size="x-small"
            variant="tonal"
            color="primary"
            :title="t('cargo.offers.summary_replied')"
          >
            {{ repliedCount }}/{{ store.total }}
          </v-chip>
          <v-chip
            v-if="toReviewCount"
            size="x-small"
            variant="flat"
            color="error"
            class="ms-1"
          >
            {{ t("cargo.offers.summary_to_review", { n: toReviewCount }) }}
          </v-chip>
        </template>
      </v-list-item>

      <!-- ── Lado cliente: lo que OFRECEMOS ────────────────────────── -->
      <v-list-item
        prepend-icon="mdi-account-tie-outline"
        :disabled="!id"
        @click="ui.openCotizacionModal('client')"
      >
        <v-list-item-title>
          {{ t("cargo.cotizacion.tab_client") }}
        </v-list-item-title>
        <template #append>
          <v-chip
            size="x-small"
            variant="tonal"
            :color="clientOfferState.color"
          >
            {{ clientOfferState.label }}
          </v-chip>
        </template>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmountDisplay } from "@shared/utils/format";
import { storeToRefs } from "pinia";
import { useRoute } from "vue-router";
import { useUiStore } from "@cargo/stores/ui.store";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useRecordChatUnread } from "@shared/detail/useRecordChatUnread";
import { useCargoOffersStore } from "@cargo/stores/cargo_offers.store";
import {
  offerNeedsReview,
  type CargoOffer,
} from "@cargo/services/cargo_offers.service";

const { t, locale } = useI18n();
const ui = useUiStore();
const store = useCargoOffersStore();
const cargoStore = useCargoStore();
const { cargo } = storeToRefs(cargoStore);
/** Hay partners con visibilidad sobre el cargo (id_partner_show1/2 informados). */
const sharedPartners = computed<boolean>(() =>
  [cargo.value?.id_partner_show1, cargo.value?.id_partner_show2].some(
    (x) => x && String(x) !== "0",
  ),
);
const route = useRoute();

const id = computed(() =>
  cargoStore.id
    ? String(cargoStore.id)
    : (route.params.id as string | undefined),
);

/** Mensajes sin leer de ESTE cargo (no el contador global del chat). */
const chatUnread = useRecordChatUnread(
  computed<number | null>(() => Number(cargoStore.id) || null),
  "cargo",
);

function hasReply(o: CargoOffer): boolean {
  const s = String(o.data_risp ?? "");
  return !!s && s !== "0000-00-00 00:00:00";
}

const repliedCount = computed(() => store.rows.filter(hasReply).length);

/** Respuestas de aerolínea que el operador aún no ha revisado (`ofstat` del legado). */
const toReviewCount = computed(
  () => store.rows.filter(offerNeedsReview).length,
);

/** Hay RFQ enviadas que aún no han contestado: se avisa en la barra. */
const hasPending = computed(
  () => store.total > 0 && repliedCount.value < store.total,
);

/**
 * Lado vettori — la oferta aceptada (ganadora) si existe; si no, la más
 * barata que haya respondido con un coste real.
 */
const highlight = computed(() => {
  const winner = store.rows.find((o) => o.accettata === "S");
  const pick =
    winner ??
    store.rows
      .filter((o) => hasReply(o) && Number(o.costo) > 0)
      .sort((a, b) => Number(a.costo) - Number(b.costo))[0];
  if (!pick) return null;
  const carrier =
    String(pick.vettore_nome ?? "") || String(pick.vettore_sigla ?? "") || "—";
  const cost = Number(pick.costo);
  const amount =
    cost > 0
      ? formatAmountDisplay(
          cost,
          String(pick.change_valuta ?? "").trim() || undefined,
          locale.value,
        )
      : "—";
  return { carrier, amount, isWinner: pick.accettata === "S" };
});

/**
 * Lado cliente — mismo mapeo de estado (N/V/A/R) que CargoOfferteBox, para
 * que barra y modal digan lo mismo.
 */
const clientOfferState = computed(() => {
  switch (String(cargo.value?.offerta ?? "N")) {
    case "A":
      return { label: t("cargo.offerte.off_accepted"), color: "success" };
    case "R":
      return { label: t("cargo.offerte.off_refused"), color: "error" };
    case "V":
      return { label: t("cargo.offerte.off_viewed"), color: "primary" };
    default:
      return { label: t("cargo.offerte.off_new"), color: "warning" };
  }
});

async function load(): Promise<void> {
  if (!id.value) return;
  await store.load(Number(id.value));
}

onMounted(load);
watch(id, load);
</script>

<style scoped>
.quote-menu :deep(.v-list-item-subtitle) {
  font-size: 11.5px;
}
</style>
