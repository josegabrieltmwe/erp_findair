<template>
  <v-menu v-model="open" location="bottom end" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <v-btn
        v-bind="menuProps"
        variant="tonal"
        size="small"
        rounded="lg"
        prepend-icon="mdi-message-text-outline"
        append-icon="mdi-chevron-down"
        data-testid="contact-menu-btn"
      >
        {{ buttonLabel }}
        <v-badge v-if="badge" :content="badge" color="error" inline class="ms-2" />
        <v-badge v-else-if="dot" dot color="warning" inline class="ms-2" data-testid="contact-menu-dot" />
      </v-btn>
    </template>
    <v-list density="compact" min-width="300" data-testid="contact-menu">
      <v-list-subheader>{{ hint }}</v-list-subheader>
      <v-list-item
        v-for="r in rows"
        :key="r.key"
        :title="r.label"
        :subtitle="r.subtitle"
      >
        <template #append>
          <v-btn
            v-for="c in r.channels"
            :key="c.kind"
            :icon="c.icon"
            :href="c.href || undefined"
            :disabled="!c.href"
            :aria-label="`${c.name}: ${r.label}`"
            :title="c.href ? c.name : `${c.name}: ${missingText}`"
            target="_blank"
            rel="noopener noreferrer"
            size="x-small"
            variant="text"
          />
        </template>
      </v-list-item>
      <template v-if="$slots.extra">
        <v-divider class="my-1" />
        <slot name="extra" :close="() => (open = false)" />
      </template>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
/**
 * Menú «Contactar»: una fila por persona (remitente, destinatario, cliente…) con tres canales —WhatsApp,
 * e-mail y llamada— que se desactivan, con el motivo en el título, si falta el dato. Los enlaces salen de
 * los datos de la dirección; nada se envía desde aquí. Compartido por las fichas de cargo y courier.
 */
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { mailtoUrl, telUrl, whatsappUrl } from "./contactLinks";

export interface ContactRecipient {
  key: string;
  label: string;
  /** Texto de apoyo bajo el nombre (p. ej. el teléfono o el e-mail que se usará). */
  subtitle?: string;
  phone?: string | null;
  email?: string | null;
}

const props = defineProps<{
  recipients: ContactRecipient[];
  /** Texto del botón; por defecto «Contactar». */
  label?: string;
  /** Contador junto al texto (p. ej. mensajes sin leer). */
  badge?: number;
  /** Punto de aviso (sin número) cuando hay algo pendiente que no es un contador, p. ej. solicitudes sin responder. */
  dot?: boolean;
}>();
const open = ref(false);
const { t } = useI18n();

const buttonLabel = computed(() => props.label ?? t("platform.contact.menu"));
const hint = computed(() => t("platform.contact.hint"));
const missingText = computed(() => t("platform.contact.missing"));

const rows = computed(() =>
  props.recipients.map((r) => ({
    key: r.key,
    label: r.label,
    subtitle: r.subtitle ?? "",
    channels: [
      { kind: "wa", icon: "mdi-whatsapp", name: t("platform.contact.whatsapp"), href: whatsappUrl(r.phone) },
      { kind: "mail", icon: "mdi-email-outline", name: t("platform.contact.email"), href: mailtoUrl(r.email) },
      { kind: "tel", icon: "mdi-phone-outline", name: t("platform.contact.call"), href: telUrl(r.phone) },
    ],
  })),
);
</script>
