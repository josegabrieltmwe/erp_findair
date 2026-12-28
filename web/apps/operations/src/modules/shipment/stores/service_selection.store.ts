import { defineStore } from "pinia";
import { ref } from "vue";
import {
  serviceSelectionService,
  type ClientServiceOption,
  type FornitoreEmptyNotice,
  type FornitoreServiceOption,
  type LiveCourierSummary,
  type RateDebugTrace,
  type SupplierChangeInfo,
} from "@shipment/services/service_selection.service";
import { fornitoriService } from "@shipment/services/fornitori.service";
import { localizedErrorText } from "@shared/utils/apiError";
import { i18n } from "@shipment/plugins/i18n";
import { awaitAsyncRequest } from "@shared/async/awaitAsyncRequest";
import { useShipmentStore } from "./shipment.store";
import { useToastStore } from "./toast.store";

/**
 * WS-S-O — Pinia store for the service selection flow.
 *
 * Owns:
 *   - the cached lists of client services (carico) and fornitore services (costo)
 *   - the loading / selecting flags so buttons can disable themselves
 *   - the cascade method that calls /api_express_service_select and
 *     refreshes the shipment store
 *
 * Does NOT own:
 *   - the current shipment id (read from useShipmentStore)
 *   - the toast notifications (delegates to useToastStore)
 */
/** Claves de `meta.live_courier.errors` cuyo valor indica TIMEOUT (mapa courier => código). */
function timedOutCouriers(live: LiveCourierSummary | null): string[] {
  const errs = live?.errors;
  if (!errs || typeof errs !== "object" || Array.isArray(errs)) return [];
  return Object.entries(errs as Record<string, unknown>)
    .filter(([, v]) => /TIMEOUT/i.test(typeof v === "string" ? v : JSON.stringify(v ?? "")))
    .map(([k]) => k);
}

export const useServiceSelectionStore = defineStore("service_selection", () => {
  const clientServices = ref<ClientServiceOption[]>([]);
  const fornitoreServices = ref<FornitoreServiceOption[]>([]);
  /** Motivo de que la lista de proveedores venga vacía (lo da el API); null si hay servicios. */
  const fornitoreNotice = ref<FornitoreEmptyNotice | null>(null);
  const loadingClient = ref(false);
  const loadingFornitore = ref(false);
  const selecting = ref(false);
  const error = ref<string | null>(null);

  // Aviso persistente de cambio de proveedor (N28): el backend NO recalcula
  // el coste cuando el proveedor cambia de verdad (no por LDV fija) y marca
  // `cost_needs_review`. Se mantiene aquí (no en un toast que desaparece)
  // hasta que el operador lo revise y lo descarte explícitamente.
  const costReviewNotice = ref<SupplierChangeInfo | null>(null);

  const shipmentStore = useShipmentStore();
  const toasts = useToastStore();

  // «Tiempos garantizados» (options.tempi_certi): acción EXPLÍCITA del operador
  // en cada búsqueda. Nunca se activa por defecto ni persiste: cualquier carga
  // normal (apertura del modal, cambio de envío, reset) la desactiva.
  const tempiCertiActive = ref(false);
  const tempiCertiError = ref<string | null>(null);
  const liveCourier = ref<LiveCourierSummary | null>(null);
  /** Couriers de la lista normal que no respondieron en plazo (p. ej. forward_air: TIMEOUT). */
  const lateCouriers = ref<string[]>([]);
  /** Clave de lo que contiene `clientServices` (envío + con/sin tiempos garantizados). */
  const clientListKey = ref<string | null>(null);
  // Descarta respuestas obsoletas (p. ej. la lenta de tiempos garantizados que
  // llega después de volver a la lista normal o de cambiar de envío).
  let clientSeq = 0;

  async function loadClient(
    shipment_id: number,
    includeUnavailable = false,
    tempiCerti = false,
  ): Promise<void> {
    const seq = ++clientSeq;
    loadingClient.value = true;
    error.value = null;
    tempiCertiError.value = null;
    if (!tempiCerti) {
      tempiCertiActive.value = false;
      liveCourier.value = null;
      lateCouriers.value = [];
    }
    try {
      const r = await serviceSelectionService.listClient(shipment_id, {
        include_unavailable: includeUnavailable,
        tempi_certi: tempiCerti,
      });
      if (seq !== clientSeq) return;
      if (r.success && r.data) {
        clientServices.value = r.data.services;
        clientListKey.value = `${shipment_id}:${tempiCerti ? "tc" : "std"}`;
        tempiCertiActive.value = tempiCerti;
        if (!tempiCerti) {
          lateCouriers.value = timedOutCouriers(
            r.data.meta?.live_courier ?? r.meta?.live_courier ?? null,
          );
        }
        liveCourier.value = tempiCerti
          ? (r.data.meta?.live_courier ?? r.meta?.live_courier ?? null)
          : null;
      } else if (tempiCerti) {
        // Se mantiene la lista anterior: el fallo solo afecta a la opción.
        tempiCertiActive.value = false;
        tempiCertiError.value = r.error ?? "tempi_certi_failed";
      } else {
        error.value = r.error ?? "Failed to load client services";
        clientServices.value = [];
        clientListKey.value = null;
      }
    } catch (e) {
      if (seq !== clientSeq) return;
      if (tempiCerti) {
        tempiCertiActive.value = false;
        tempiCertiError.value = (e as Error).message || "tempi_certi_failed";
      } else {
        error.value = (e as Error).message;
        clientServices.value = [];
        clientListKey.value = null;
      }
    } finally {
      if (seq === clientSeq) loadingClient.value = false;
    }
  }

  /**
   * Recarga la lista normal y AÑADE los servicios de los couriers que llegaron
   * tarde (fusión por fornitore_id; no toca los que ya estaban). La respuesta
   * tardía la deja el API en caché, así que normalmente llega al instante.
   */
  async function loadLateCouriers(shipment_id: number): Promise<void> {
    const seq = ++clientSeq;
    try {
      const r = await serviceSelectionService.listClient(shipment_id, {
        include_unavailable: false,
        tempi_certi: false,
      });
      if (seq !== clientSeq || !r.success || !r.data) return;
      const have = new Set(
        clientServices.value.map((s) => Number(s.fornitore_id ?? 0)),
      );
      const added = r.data.services.filter(
        (s) => !have.has(Number(s.fornitore_id ?? 0)),
      );
      clientServices.value = [...clientServices.value, ...added];
      lateCouriers.value = timedOutCouriers(
        r.data.meta?.live_courier ?? r.meta?.live_courier ?? null,
      );
    } catch {
      // se mantiene la lista actual
    }
  }

  /** Pide la lista con «tiempos garantizados» (mantiene la anterior hasta que llegue). */
  function loadClientTempiCerti(
    shipment_id: number,
    includeUnavailable = false,
  ): Promise<void> {
    return loadClient(shipment_id, includeUnavailable, true);
  }

  async function loadFornitore(
    shipment_id: number,
    includeUnavailable = false,
  ): Promise<void> {
    loadingFornitore.value = true;
    error.value = null;
    fornitoreNotice.value = null;
    try {
      const r = await serviceSelectionService.listFornitore(shipment_id, {
        include_unavailable: includeUnavailable,
      });
      if (r.success && r.data) {
        fornitoreNotice.value = r.data.notice ?? null;
        // The endpoint may return either grouped-by-fornitore or a flat list;
        // accept both shapes.
        const raw = r.data.services as unknown[];
        if (raw.length > 0 && (raw[0] as { services?: unknown }).services) {
          fornitoreServices.value = raw as FornitoreServiceOption[];
        } else {
          // Flat — group locally by fornitore_id.
          const grouped = new Map<number, FornitoreServiceOption>();
          for (const item of raw as Array<Record<string, unknown>>) {
            const fid = Number(item.fornitore_id ?? item.id_fornitore ?? 0);
            if (!grouped.has(fid)) {
              grouped.set(fid, {
                fornitore_id: fid,
                fornitore_name: String(
                  item.fornitore_name ?? item.fornitore ?? `#${fid}`,
                ),
                services: [],
              });
            }
            grouped.get(fid)!.services.push({
              id_servizio_fornitore: Number(item.id_servizio_fornitore ?? 0),
              description: String(item.description ?? item.service_name ?? ""),
              cost: Number(item.cost ?? item.price ?? 0),
              fuel_surcharge: Number(item.fuel_surcharge ?? 0),
              currency: String(item.currency ?? "EUR"),
              available: item.available !== false,
            });
          }
          fornitoreServices.value = Array.from(grouped.values());
        }
      } else {
        error.value = r.error ?? "Failed to load fornitore services";
        fornitoreServices.value = [];
      }
    } catch (e) {
      error.value = (e as Error).message;
      fornitoreServices.value = [];
    } finally {
      loadingFornitore.value = false;
    }
  }

  /**
   * Persist client service selection + cascade to fornitore. The backend
   * does the heavy lifting (rate engine + supplementi). We just refresh
   * the shipment store after the call returns.
   */
  async function selectAndCascade(
    shipment_id: number,
    service_id: number,
    fornitore_id?: number,
  ): Promise<boolean> {
    selecting.value = true;
    try {
      const r = await serviceSelectionService.select(
        shipment_id,
        service_id,
        fornitore_id,
      );
      if (r.success) {
        toasts.push(
          "success",
          `Servicio asignado${r.data?.service?.description ? ": " + r.data.service.description : ""}`,
        );
        if (r.data?.price_locked) {
          toasts.push(
            "info",
            "Carico bloqueado por lock — precio cliente no recalculado",
          );
        }
        // El proveedor cambió de verdad (no por LDV fija): el coste guardado
        // es todavía el del proveedor anterior — avisar y dejar el aviso
        // visible hasta que el operador lo revise.
        if (r.data?.cost_needs_review) {
          const supplier = r.data.supplier ?? null;
          costReviewNotice.value = supplier;
          toasts.push(
            "warning",
            `Proveedor cambiado (#${supplier?.before ?? "?"} → #${supplier?.after ?? "?"}): revisa el coste manualmente`,
            0,
          );
        }
        await shipmentStore.load(shipment_id);
        return true;
      }
      toasts.push("error", r.error ?? r.error_code ?? "Selection failed");
      return false;
    } catch (e) {
      toasts.push("error", (e as Error).message);
      return false;
    } finally {
      selecting.value = false;
    }
  }

  /**
   * El precio de una asignación manual con coste vivo del courier lo recalcula un consumidor del API fuera de la
   * petición: se sondea su estado y se recarga la expedición al terminar. Un recálculo que no consigue el coste no toca
   * los importes y se avisa (nunca se deja un 0 sin decirlo). `selecting` sigue activo mientras se espera.
   */
  async function settleRecalc(
    shipment_id: number,
    r: { recalc?: { request_id: number; poll_after_ms?: number }; recalc_error?: string },
  ): Promise<void> {
    if (r.recalc_error) {
      toasts.push("warning", i18n.global.t("shipment.service.recalc_failed"), 0);
      return;
    }
    if (!r.recalc) return;
    try {
      const state = await awaitAsyncRequest(r.recalc.request_id, r.recalc.poll_after_ms);
      if (state.status === "done") {
        await shipmentStore.load(shipment_id);
      } else if (state.error_code !== "STALE" && state.error_code !== "SUPERSEDED") {
        toasts.push("warning", i18n.global.t("shipment.service.recalc_failed"), 0);
      }
    } catch {
      toasts.push("warning", i18n.global.t("shipment.service.recalc_unavailable"), 0);
    }
  }

  /**
   * Asignación MANUAL de un servicio del courier (click en una fila de la tabla
   * de fornitori). Paridad legacy `FornSet` → spedy_update_forn_set.php:
   * persiste id_fornitore + id_servizio_fornitore (= id de la fila) + los
   * costes de ESA fila, y NO toca id_servizio (el comercial se mantiene).
   *
   * Es distinto de `selectAndCascade` (que parte del servicio COMERCIAL y deja
   * que el motor elija el courier): aquí el usuario elige explícitamente el
   * servicio courier, así que se asigna tal cual el de la fila clicada.
   */
  async function assignFornitoreService(
    shipment_id: number,
    fornitore_id: number,
    svc: {
      id_servizio_fornitore: number;
      cost?: number;
      fuel_surcharge?: number;
      currency?: string;
      zone_code?: string;
    },
  ): Promise<boolean> {
    selecting.value = true;
    try {
      const r = await fornitoriService.setService(shipment_id, {
        id_fornitore: fornitore_id,
        id_servizio_fornitore: svc.id_servizio_fornitore,
        cst: svc.cost,
        fuel: svc.fuel_surcharge,
        prvl: svc.currency,
        apizona: svc.zone_code,
      });
      if (r.success && !r.etxt) {
        toasts.push("success", "Servicio del courier asignado");
        await shipmentStore.load(shipment_id);
        await settleRecalc(shipment_id, r);
        return true;
      }
      toasts.push("error", r.etxt || r.error || "Selection failed");
      return false;
    } catch (e) {
      // 409 READONLY_SHIPMENT (fornitore_lk='S'): el backend manda texto tecnico
      // en ingles ("Supplier is locked (fornitore_lk)..."); localizedErrorText lo
      // sustituye por errors.api.READONLY_SHIPMENT si el codigo trae traduccion.
      toasts.push(
        "error",
        localizedErrorText(
          e,
          { t: i18n.global.t, te: i18n.global.te },
          (e as Error).message,
        ),
      );
      return false;
    } finally {
      selecting.value = false;
    }
  }

  async function clear(shipment_id: number): Promise<boolean> {
    selecting.value = true;
    try {
      const r = await serviceSelectionService.clear(shipment_id);
      if (r.success) {
        toasts.push("success", "Service cleared");
        await shipmentStore.load(shipment_id);
        return true;
      }
      toasts.push("error", r.error ?? "Clear failed");
      return false;
    } catch (e) {
      toasts.push("error", (e as Error).message);
      return false;
    } finally {
      selecting.value = false;
    }
  }

  /** Apaga «tiempos garantizados» sin tocar la lista (cierre del modal). */
  function resetTempiCerti(): void {
    clientSeq++;
    loadingClient.value = false;
    tempiCertiActive.value = false;
    tempiCertiError.value = null;
    liveCourier.value = null;
  }

  /** El operador ya revisó el coste tras el cambio de proveedor: descarta el aviso. */
  function dismissCostReview(): void {
    costReviewNotice.value = null;
  }

  function reset(): void {
    clientServices.value = [];
    fornitoreServices.value = [];
    fornitoreNotice.value = null;
    error.value = null;
    costReviewNotice.value = null;
    clientSeq++; // invalida cualquier petición en vuelo
    loadingClient.value = false;
    tempiCertiActive.value = false;
    tempiCertiError.value = null;
    liveCourier.value = null;
    clientListKey.value = null;
  }

  // ─── Price-derivation trace (legacy DebugPrezzo) ──────────────────────────
  const debugOpen = ref(false);
  const debugLoading = ref(false);
  const debugServiceName = ref("");
  const debugTrace = ref<RateDebugTrace | null>(null);

  /**
   * Fetch the step-by-step pricing trace for one client service and open the
   * panel. Lists with debug=true (which forces a recalc, since cached results
   * carry no trace) and extracts the requested service's trace.
   */
  async function explainClientPrice(
    shipment_id: number,
    service_id: number,
    service_name: string,
  ): Promise<void> {
    debugServiceName.value = service_name;
    debugTrace.value = null;
    debugOpen.value = true;
    debugLoading.value = true;
    try {
      const r = await serviceSelectionService.listClient(shipment_id, {
        include_unavailable: true,
        debug: true,
      });
      if (r.success && r.data) {
        const svc = r.data.services.find((s) => s.service_id === service_id);
        debugTrace.value = svc?.debug_trace ?? null;
      }
    } catch (e) {
      error.value = (e as Error).message;
    } finally {
      debugLoading.value = false;
    }
  }

  /**
   * Fetch the step-by-step pricing trace for one FORNITORE child service and
   * open the panel (legacy DebugPrezzo quale=F). Mirrors explainClientPrice.
   */
  async function explainFornitorePrice(
    shipment_id: number,
    fornitore_id: number,
    id_servizio_fornitore: number,
    service_name: string,
  ): Promise<void> {
    debugServiceName.value = service_name;
    debugTrace.value = null;
    debugOpen.value = true;
    debugLoading.value = true;
    try {
      const r = await serviceSelectionService.listFornitore(shipment_id, {
        include_unavailable: true,
        debug: true,
      });
      if (r.success && r.data) {
        const groups = (r.data.services ?? []) as FornitoreServiceOption[];
        const grp = groups.find((g) => g.fornitore_id === fornitore_id);
        const svc = grp?.services.find(
          (s) => Number(s.id_servizio_fornitore) === id_servizio_fornitore,
        );
        debugTrace.value =
          (svc?.debug_trace as RateDebugTrace | undefined) ?? null;
      }
    } catch (e) {
      error.value = (e as Error).message;
    } finally {
      debugLoading.value = false;
    }
  }

  return {
    clientServices,
    fornitoreServices,
    fornitoreNotice,
    loadingClient,
    loadingFornitore,
    selecting,
    error,
    costReviewNotice,
    tempiCertiActive,
    tempiCertiError,
    liveCourier,
    lateCouriers,
    clientListKey,
    loadClient,
    loadLateCouriers,
    loadClientTempiCerti,
    resetTempiCerti,
    loadFornitore,
    selectAndCascade,
    assignFornitoreService,
    dismissCostReview,
    clear,
    reset,
    debugOpen,
    debugLoading,
    debugServiceName,
    debugTrace,
    explainClientPrice,
    explainFornitorePrice,
  };
});
