<template>
  <!--
    Centro de notificaciones — la campana de la barra superior.

    Muchas cosas ocurren sin que el operario se entere: el stock de AWB se
    agota, un vettore contesta un RFQ y nadie lo mira. Antes había que entrar a
    mirar la pantalla concreta; aquí aparecen solas, con acciones sugeridas.

    Clona el patrón de PlatformChatBadge (badge + panel + polling 60s + cierre
    por clic-fuera y Escape), que es el ya probado en producción.
  -->
  <div class="ptb-notif" :class="{ 'ptb-notif--open': open }">
    <button
      ref="bellBtn"
      type="button"
      class="ptb-iconbtn ptb-notif-btn"
      :title="bellTitle"
      :aria-label="bellTitle"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="toggle"
    >
      <v-icon
        :icon="unread > 0 ? 'mdi-bell-ring-outline' : 'mdi-bell-outline'"
        size="18"
      />
      <span v-if="unread > 0" class="ptb-notif-dot">
        {{ unread > 99 ? "99+" : unread }}
      </span>
    </button>

    <div
      v-if="open"
      class="ptb-notif-panel"
      role="dialog"
      :aria-label="t('platform.notifications.title') as string"
      @click.stop
    >
      <div class="ptb-notif-head">
        <span class="ptb-notif-title">
          {{ t("platform.notifications.title") }}
          <span v-if="unread > 0" class="ptb-notif-count">{{
            unread > 99 ? "99+" : unread
          }}</span>
        </span>
        <button
          v-if="unread > 0"
          type="button"
          class="ptb-notif-link"
          @click="markAllRead"
        >
          {{ t("platform.notifications.mark_all_read") }}
        </button>
      </div>

      <div v-if="loading && !items.length" class="ptb-notif-empty">
        {{ t("platform.notifications.loading") }}
      </div>

      <div v-else-if="!items.length" class="ptb-notif-empty">
        <v-icon
          icon="mdi-bell-check-outline"
          size="28"
          class="ptb-notif-empty-icon"
        />
        <div>{{ t("platform.notifications.empty") }}</div>
      </div>

      <div v-else class="ptb-notif-list" role="list">
        <div
          v-for="n in items"
          :key="n.id"
          class="ptb-notif-item"
          role="listitem"
          :class="[
            `ptb-notif-item--${n.severity}`,
            n.status === 'read'
              ? 'ptb-notif-item--read'
              : 'ptb-notif-item--new',
          ]"
          @click="markRead(n)"
        >
          <v-icon
            :icon="severityIcon(n.severity)"
            size="18"
            class="ptb-notif-item-icon"
          />
          <div class="ptb-notif-item-main">
            <div class="ptb-notif-item-title">{{ n.title }}</div>
            <div v-if="n.body" class="ptb-notif-item-body" :title="n.body">
              {{ n.body }}
            </div>
            <div class="ptb-notif-item-foot">
              <span
                class="ptb-notif-item-age"
                :title="absoluteDate(n.created)"
                >{{ relativeAge(n.created) }}</span
              >
              <!-- Las acciones son el punto: el aviso propone qué hacer, no
                   sólo informa de que algo pasó. -->
              <button
                v-for="(a, i) in n.actions"
                :key="i"
                type="button"
                class="ptb-notif-action"
                @click.stop="runAction(n, a)"
              >
                {{ a.label }}
              </button>
            </div>
          </div>
          <!-- Descartar: icono discreto arriba a la derecha, separado de las acciones
               del aviso, para que no compita con ellas ni se pulse sin querer. -->
          <button
            type="button"
            class="ptb-notif-dismiss"
            :title="t('platform.notifications.dismiss') as string"
            :aria-label="t('platform.notifications.dismiss') as string"
            @click.stop="dismiss(n)"
          >
            <v-icon icon="mdi-close" size="14" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
} from "vue";
import { useI18n } from "vue-i18n";

const { t, locale } = useI18n();

interface NotificationAction {
  kind: "navigate" | "open_modal" | "dismiss";
  label: string;
  target: string;
  params?: Record<string, unknown>;
}

interface NotificationItem {
  id: number;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string;
  actions: NotificationAction[];
  status: "new" | "read";
  created: string;
}

const items = ref<NotificationItem[]>([]);
const unread = ref(0);
const open = ref(false);
const loading = ref(false);
const bellBtn = ref<HTMLButtonElement | null>(null);
let pollHandle: number | null = null;

const bellTitle = computed(() =>
  unread.value === 0
    ? (t("platform.notifications.title_none") as string)
    : (t("platform.notifications.title_count", {
        count: unread.value,
      }) as string),
);

function severityIcon(s: string): string {
  if (s === "critical") return "mdi-alert-octagon";
  if (s === "warning") return "mdi-alert";
  return "mdi-information-outline";
}

/** Antigüedad en texto corto. Un timestamp absoluto obliga a calcular
    mentalmente si el aviso es de hace una hora o de la semana pasada. */
function relativeAge(iso: string): string {
  const ts = new Date(iso.replace(" ", "T")).getTime();
  if (Number.isNaN(ts)) return "";
  const mins = Math.floor((Date.now() - ts) / 60_000);
  if (mins < 1) return t("platform.notifications.age_now") as string;
  if (mins < 60)
    return t("platform.notifications.age_min", { n: mins }) as string;
  const hours = Math.floor(mins / 60);
  if (hours < 24)
    return t("platform.notifications.age_hour", { n: hours }) as string;
  return t("platform.notifications.age_day", {
    n: Math.floor(hours / 24),
  }) as string;
}

/** Fecha completa en el formato local de la interfaz, para el tooltip de la antigüedad. */
function absoluteDate(iso: string): string {
  const d = new Date(iso.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(String(locale.value), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

async function fetchInbox(): Promise<void> {
  loading.value = true;
  try {
    const r = await fetch("/bff/v1/api_notifications", {
      credentials: "include",
      // Idioma de la interfaz (no el del perfil): el API compone el texto de cada aviso en él.
      headers: {
        Accept: "application/json",
        "X-Tmwe-Lang": String(locale.value),
      },
    });
    if (!r.ok) return;
    const body = await r.json();
    // Unified_Response_Trait envuelve como { success, data }.
    const data = body?.data ?? body;
    if (data && typeof data === "object") {
      items.value = Array.isArray(data.items) ? data.items : [];
      unread.value = Number(data.unread_count ?? 0);
    }
  } catch {
    // Error de red: la campana mantiene el último valor en vez de romper
    // la barra superior entera.
  } finally {
    loading.value = false;
  }
}

async function postAction(
  action: "read" | "dismiss",
  ids?: number[],
): Promise<void> {
  try {
    await fetch("/bff/v1/api_notifications_action", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Busy": "off",
      },
      body: JSON.stringify(ids ? { action, ids } : { action }),
    });
  } catch {
    // idem: no romper la UI por un fallo de red
  }
  await fetchInbox();
}

function markAllRead(): void {
  void postAction("read");
}

/** Pulsar un aviso lo da por visto: el indicador de «nuevo» desaparece sin tener que usar «marcar todas». */
function markRead(n: NotificationItem): void {
  if (n.status === "read") return;
  n.status = "read";
  unread.value = Math.max(0, unread.value - 1);
  void postAction("read", [n.id]);
}

function dismiss(n: NotificationItem): void {
  // Optimista: la fila desaparece al instante y el refetch confirma. Esperar
  // al servidor para quitar algo que el usuario acaba de descartar se siente
  // roto.
  items.value = items.value.filter((x) => x.id !== n.id);
  void postAction("dismiss", [n.id]);
}

/**
 * Ejecuta la acción elegida.
 *
 * `open_modal` no abre nada por sí mismo: emite un evento global que la app
 * de destino escucha. El centro no puede conocer los diálogos de cada módulo
 * —vive en el paquete compartido— y tampoco debe.
 */
function runAction(n: NotificationItem, a: NotificationAction): void {
  if (a.kind === "dismiss") {
    dismiss(n);
    return;
  }
  if (a.kind === "navigate" && a.target) {
    void postAction("read", [n.id]);
    window.location.href = a.target;
    return;
  }
  if (a.kind === "open_modal" && a.target) {
    void postAction("read", [n.id]);
    window.dispatchEvent(
      new CustomEvent("tmwe:notification-action", {
        detail: {
          modal: a.target,
          params: a.params ?? {},
          notification_id: n.id,
        },
      }),
    );
    open.value = false;
  }
}

function toggle(): void {
  open.value = !open.value;
  if (open.value) void fetchInbox();
}

function onWindowClick(ev: MouseEvent): void {
  if (!open.value) return;
  const target = ev.target as HTMLElement | null;
  if (target && target.closest(".ptb-notif")) return;
  open.value = false;
}

function onKey(ev: KeyboardEvent): void {
  if (ev.key === "Escape" && open.value) {
    open.value = false;
    // El foco vuelve a la campana (si no, se pierde en el body para quien navega con teclado).
    void nextTick(() => bellBtn.value?.focus());
  }
}

// Al cambiar el idioma de la interfaz, la bandeja se vuelve a pedir en el idioma nuevo.
watch(locale, () => {
  void fetchInbox();
});

onMounted(() => {
  void fetchInbox();
  pollHandle = window.setInterval(() => {
    void fetchInbox();
  }, 60_000);
  window.addEventListener("click", onWindowClick);
  window.addEventListener("keydown", onKey);
});

onBeforeUnmount(() => {
  if (pollHandle !== null) window.clearInterval(pollHandle);
  window.removeEventListener("click", onWindowClick);
  window.removeEventListener("keydown", onKey);
});
</script>

<style scoped lang="scss">
.ptb-notif {
  position: relative;
  display: inline-flex;
}
.ptb-notif-btn {
  position: relative;
}
.ptb-notif-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: rgb(var(--v-theme-error));
  color: white;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
  letter-spacing: 0.02em;
}

.ptb-notif-panel {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  width: 380px;
  max-width: 90vw;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color, 0, 0, 0), 0.08);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  padding: 6px;
  z-index: 1000;
}

.ptb-notif-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 4px 8px 6px;
}
.ptb-notif-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgb(var(--v-theme-on-surface-variant));
}
.ptb-notif-count {
  display: inline-block;
  min-width: 16px;
  margin-left: 4px;
  padding: 0 5px;
  border-radius: 8px;
  background: rgb(var(--v-theme-error));
  color: white;
  font-size: 10px;
  line-height: 16px;
  text-align: center;
  letter-spacing: 0;
}
.ptb-notif-link {
  font-size: 11px;
  color: rgb(var(--v-theme-primary));
  background: none;
  border: 0;
  cursor: pointer;
}

.ptb-notif-empty {
  padding: 22px 8px;
  text-align: center;
  font-size: 12px;
  color: rgb(var(--v-theme-on-surface-variant));
}
.ptb-notif-empty-icon {
  display: block;
  margin: 0 auto 6px;
  opacity: 0.55;
}

/* Tope de alto: con 50 avisos el panel no debe tapar la pantalla entera. */
.ptb-notif-list {
  max-height: 60vh;
  overflow-y: auto;
  overflow-x: hidden;
}

.ptb-notif-item {
  position: relative;
  display: flex;
  gap: 10px;
  padding: 10px 28px 10px 12px;
  border-radius: 6px;
  border-left: 3px solid transparent;
  cursor: default;
}
/* Separador fino entre avisos: sin él, tres avisos seguidos se leen como un solo bloque. */
.ptb-notif-item + .ptb-notif-item {
  margin-top: 2px;
  box-shadow: 0 -1px 0 rgba(var(--v-border-color, 0, 0, 0), 0.06);
}
.ptb-notif-item:hover {
  background: rgb(var(--v-theme-surface-variant));
}
/* La franja lateral y el icono distinguen la severidad sin leer el texto. */
.ptb-notif-item--critical {
  border-left-color: rgb(var(--v-theme-error));
}
.ptb-notif-item--warning {
  border-left-color: rgb(var(--v-theme-warning));
}
.ptb-notif-item--info {
  border-left-color: rgb(var(--v-theme-info));
}
.ptb-notif-item--critical .ptb-notif-item-icon {
  color: rgb(var(--v-theme-error));
}
.ptb-notif-item--warning .ptb-notif-item-icon {
  color: rgb(var(--v-theme-warning));
}
.ptb-notif-item--info .ptb-notif-item-icon {
  color: rgb(var(--v-theme-info));
}
/* Ya leída: sigue visible pero deja de competir por la atención. */
.ptb-notif-item--read {
  opacity: 0.6;
}
.ptb-notif-item--read .ptb-notif-item-title {
  font-weight: 500;
}
/* Sin leer: título en negrita y punto, para distinguirlo de lo ya visto. */
.ptb-notif-item--new .ptb-notif-item-title {
  font-weight: 700;
}
.ptb-notif-item--new::after {
  content: "";
  position: absolute;
  top: 14px;
  right: 10px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgb(var(--v-theme-primary));
}
/* Con el punto de «nuevo» y el botón de descartar en la misma esquina, este último gana al pasar el ratón. */
.ptb-notif-item--new:hover::after,
.ptb-notif-item--new:focus-within::after {
  display: none;
}

.ptb-notif-item-icon {
  margin-top: 1px;
  flex-shrink: 0;
}
.ptb-notif-item-main {
  flex: 1;
  min-width: 0;
}
.ptb-notif-item-title {
  font-size: 13px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.ptb-notif-item-body {
  font-size: 12px;
  line-height: 1.4;
  color: rgb(var(--v-theme-on-surface-variant));
  margin-top: 3px;
  /* Correos y nombres largos no deben desbordar el panel; el texto completo queda en el tooltip. */
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ptb-notif-item-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 6px;
}
.ptb-notif-item-age {
  font-size: 11px;
  color: rgb(var(--v-theme-on-surface-variant));
}
.ptb-notif-action {
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
  background: none;
  border: 0;
  padding: 2px 0;
  cursor: pointer;
}
.ptb-notif-action:hover {
  text-decoration: underline;
}

.ptb-notif-dismiss {
  position: absolute;
  top: 6px;
  right: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.12s;
}
.ptb-notif-item:hover .ptb-notif-dismiss,
.ptb-notif-item:focus-within .ptb-notif-dismiss,
.ptb-notif-dismiss:focus-visible {
  opacity: 1;
}
.ptb-notif-dismiss:hover {
  background: rgba(var(--v-border-color, 0, 0, 0), 0.08);
}
/* Pantallas táctiles: no hay hover, el icono tiene que verse siempre. */
@media (hover: none) {
  .ptb-notif-dismiss {
    opacity: 0.7;
  }
}
.ptb-notif-link:focus-visible,
.ptb-notif-action:focus-visible,
.ptb-notif-dismiss:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
  border-radius: 4px;
}
</style>
