import { addressAirport } from "@cargo/utils/routeDefaults";
import { defineStore } from "pinia";
import { i18n } from "@cargo/plugins/i18n";
import {
  incompleteErrorText,
  type IncompleteTranslate,
} from "@shared/listing/incompleteShipment";
import { ref, computed } from "vue";
import { useEntityCreate } from "@tmwe/shared-frontend/composables/useEntityCreate";
import {
  cargoService,
  packagesService,
  cargoAddressesService,
  type CargoAddress,
  type CargoAddressTipo,
  type CargoSede,
} from "@cargo/services/cargo.service";
import { http } from "@cargo/services/http";
import { anagraficaService } from "@cargo/services/anagrafica.service";
import { useToastStore } from "./toast.store";
import type { Cargo, CargoPackage } from "@cargo/services/cargo.types";
import {
  terminalAddressService,
  type LegRole,
  type LinkedLegInfo,
} from "@cargo/services/terminal_address.service";
import { useCargoState } from "@cargo/composables/useCargoState";
import { validateDraft, type Translate } from "@cargo/validation/cargoRules";
import { hasNewRowWithoutWeight } from "../utils/packagesValidation";

export const useCargoStore = defineStore("cargo", () => {
  const cargo = ref<Cargo | null>(null);
  const packages = ref<CargoPackage[]>([]);
  const destination = ref<CargoAddress | null>(null);
  const pickup = ref<CargoAddress | null>(null);
  const agency = ref<CargoAddress | null>(null);
  const handler = ref<CargoAddress | null>(null);
  /** Sede interna del cliente: origen del cargo cuando no hay presa propia. */
  const sede = ref<CargoSede | null>(null);
  /** true si el origen se hereda de la sede (no existe fila de presa activa). */
  const usesSedeAddress = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  /** Machine-readable code of the last load failure. `NOT_FOUND` = cargo
   *  missing / soft-deleted / no access — a permanent state the UI shows
   *  without a (pointless) retry button. */
  const errorCode = ref<string | null>(null);
  /** Resolved client display name. Hydrated separately because the cargo
   *  payload does not embed `cliente` (only `id_cliente`). */
  const clientName = ref<string>("");

  const id = computed<number | null>(() =>
    cargo.value ? Number(cargo.value.id) : null,
  );

  const toasts = useToastStore();

  // ─── Draft scope (edit-in-buffer + Save, no autosave) ─────────────────
  // While a modal is open we collect edits in a BUFFER instead of hitting the
  // backend on every blur. `cargo.value` is updated optimistically so the UI
  // stays live, but nothing is persisted until `commitDraft()`. Cancelling
  // reverts to the snapshot taken in `beginDraft()`.
  //
  // Scope: only scalar `Cargo` fields (the columns of `spedizioni_cargo`).
  // Sub-flows that own their own store + endpoint — charges
  // (cargoChargesStore), addresses, packages, HAWB, flight legs — are NOT
  // routed through the draft; they keep their own save semantics.
  const draftActive = ref(false);
  const draftPatch = ref<Partial<Cargo>>({});
  const draftSnapshot = ref<Cargo | null>(null);
  /** Field → message map produced by the last failed commit (for the modal). */
  const lastDraftErrors = ref<Record<string, string>>({});

  // Lock helper, reused from the box readonly logic so the draft never tries
  // to persist (or block on) fields that are read-only by cargo state.
  // `useCargoState` wants a ComputedRef, so wrap the plain ref.
  const { readonly: isFieldLocked } = useCargoState(
    computed(() => cargo.value),
  );

  /** Columnas del cargo que el backend recalcula a partir de los bultos en cada alta/edición/baja
   *  (Cargo_Packages_Controller: `peso` es la suma; `colli`/`pesor` siguen el mismo recálculo). */
  const PACKAGE_DERIVED_FIELDS = ["peso", "colli", "pesor"] as const;

  /** Campos cuyo guardado obliga a releer las direcciones. El backend NO deriva nada más de ellos: reasignar
   *  `id_partner` por país del terminal se quitó por paridad con el legado (la asignación es manual). */
  const AIRPORT_FIELDS = ["terminal_part", "terminal_dest"] as const;

  /**
   * Resultado del último cambio de aeropuerto: qué tramos express enlazados llevan ahora la dirección de terminal
   * vieja (`side_effects.linked_legs` del PATCH) y desde cuándo. null = nada que avisar.
   */
  const airportChange = ref<{ legs: LinkedLegInfo[]; cargoId: number } | null>(
    null,
  );

  function dismissAirportChange(): void {
    airportChange.value = null;
  }

  /** Actualiza la dirección de terminal de UN tramo (lo pide la persona) y lo marca al día. */
  async function syncLegTerminal(role: LegRole): Promise<boolean> {
    if (!id.value) return false;
    try {
      await terminalAddressService.syncLeg(id.value, role);
      const cur = airportChange.value;
      if (cur) {
        cur.legs = cur.legs.filter((l) => l.role !== role);
        if (!cur.legs.length) airportChange.value = null;
      }
      toasts.push("success", i18n.global.t("cargo.routechange.leg_updated"));
      return true;
    } catch (err) {
      const e = err as { errorCode?: string; message?: string };
      // Terminal sin dirección: la ficha ofrece completarla; aquí solo se avisa.
      toasts.push(
        "error",
        e.errorCode === "TERMINAL_ADDRESS_MISSING"
          ? i18n.global.t("cargo.routechange.leg_no_address")
          : i18n.global.t("cargo.routechange.leg_error"),
      );
      return false;
    }
  }

  const isDraftDirty = computed(() => Object.keys(draftPatch.value).length > 0);

  /** Open a buffered edit scope. No-op if one is already active. */
  function beginDraft(): void {
    if (draftActive.value) return;
    draftSnapshot.value = cargo.value ? { ...cargo.value } : null;
    draftPatch.value = {};
    draftActive.value = true;
  }

  /** Internal: the real persistence path (shared by `update` + `commitDraft`). */
  async function persistUpdate(patch: Partial<Cargo>): Promise<boolean> {
    if (!id.value) return false;
    saving.value = true;
    try {
      const res = await cargoService.update(id.value, patch);
      if (!res.success) {
        // «Controlado» rechazado por incompleto: se explica qué falta y se recarga para que el
        // selector no se quede en «controlado» sin estarlo.
        const incompleteMsg = incompleteErrorText(
          res as Parameters<typeof incompleteErrorText>[0],
          i18n.global.t as unknown as IncompleteTranslate,
        );
        if (incompleteMsg) {
          toasts.push("error", incompleteMsg);
          await load(id.value);
          return false;
        }
        toasts.push("error", res.error ?? "Update failed");
        return false;
      }
      // El backend acepta la peticion (success:true) aunque descarte campos:
      // los que no estan en la whitelist salen en `ignored_fields` y los que
      // protege un candado (o una factura emitida) en `blocked_by_lock` /
      // `blocked_by_invoice`. Sin mostrarlos, un campo que no se guarda es
      // INVISIBLE — el toast dice "guardado" y solo al recargar se ve que no
      // se persistio.
      //
      // El PATCH de unified_cargo_shipment devuelve esos metadatos DENTRO de
      // `data` ({updated, header_updated, ignored_fields, ...}), no la fila.
      // Se leen de `data` y, por compatibilidad, tambien de la raiz.
      //
      // `action` se filtra: es el discriminador de ruta del propio ERP, no un
      // campo que el operador haya intentado guardar.
      type UpdateMeta = {
        ignored_fields?: string[];
        blocked_by_lock?: string[];
        blocked_by_invoice?: string[];
        header_updated?: unknown;
      };
      const root = res as unknown as UpdateMeta;
      const body = (res.data ?? {}) as unknown as UpdateMeta;
      const ignored = [
        ...(body.ignored_fields ?? root.ignored_fields ?? []),
      ].filter((f) => f !== "action");
      const blocked = [
        ...(body.blocked_by_lock ?? root.blocked_by_lock ?? []),
        ...(body.blocked_by_invoice ?? root.blocked_by_invoice ?? []),
      ];

      // Reflejar en el estado local lo que el backend ha aceptado. Antes se
      // mezclaba `res.data` tal cual: como el PATCH no devuelve la fila, los
      // campos editados conservaban el valor viejo y los controles atados al
      // store (p. ej. los interruptores de accesorios acc_*) volvian atras
      // aunque la BD si se hubiera actualizado. Si algun dia el backend
      // devuelve la fila, se sigue mezclando.
      const rejected = new Set([...ignored, ...blocked]);
      const accepted = Object.fromEntries(
        Object.entries(patch).filter(([k]) => !rejected.has(k)),
      ) as Partial<Cargo>;
      const returnsRow = res.data && !("header_updated" in body);
      cargo.value = {
        ...(cargo.value as Cargo),
        ...accepted,
        ...(returnsRow ? res.data : {}),
      };

      if (blocked.length) {
        toasts.push(
          "warning",
          i18n.global.t("cargo.toast.blocked_by_lock", {
            fields: blocked.join(", "),
          }),
        );
      } else if (ignored.length) {
        toasts.push(
          "warning",
          i18n.global.t("cargo.toast.ignored_fields", {
            fields: ignored.join(", "),
          }),
        );
      } else {
        toasts.push("success", i18n.global.t("cargo.toast.saved"));
      }
      if (AIRPORT_FIELDS.some((k) => k in accepted)) {
        const fx =
          (
            res.data as
              | { side_effects?: { linked_legs?: LinkedLegInfo[] } }
              | undefined
          )?.side_effects ??
          (
            res as unknown as {
              side_effects?: { linked_legs?: LinkedLegInfo[] };
            }
          ).side_effects;
        const legs = fx?.linked_legs ?? [];
        // Solo los tramos con la dirección vieja: los que ya están al día no necesitan aviso.
        airportChange.value = {
          cargoId: id.value,
          legs: legs.filter((l) => !l.up_to_date),
        };
        // Sin await: la ficha ya tiene el valor guardado; lo derivado llega cuando llegue.
        void refreshAfterAirportChange().catch(() => undefined);
      }
      return true;
    } catch (err) {
      toasts.push("error", (err as Error).message);
      return false;
    } finally {
      saving.value = false;
    }
  }

  /**
   * Draft creation — POST /unified_cargo_shipment, returns the new id
   * (backend key `shipment_id`). The generic flow lives in the shared
   * useEntityCreate composable; here we only bind the app http + toast.
   */
  const { saving: creating, create: createDraft } = useEntityCreate<
    { customer_id: number } & Record<string, unknown>
  >({
    http,
    endpoint: "/unified_cargo_shipment",
    idKey: "shipment_id",
    onError: (msg) => toasts.push("error", msg),
  });

  async function create(
    customerId: number,
    extra: Record<string, unknown> = {},
  ): Promise<number | null> {
    return createDraft({ customer_id: customerId, ...extra });
  }

  /** Vacía todo lo que cuelga de las direcciones. El store es global: sin esto, al abrir otro cargo se ve
   *  la sede (y el origen heredado) del anterior hasta la primera acción que relea direcciones. */
  function resetAddresses(): void {
    destination.value = null;
    pickup.value = null;
    agency.value = null;
    handler.value = null;
    sede.value = null;
    usesSedeAddress.value = false;
  }

  /** Único punto que vuelca la respuesta de direcciones al store (load y refreshAddresses). */
  function applyAddresses(d: {
    destination: CargoAddress | null;
    pickup: CargoAddress | null;
    agency: CargoAddress | null;
    handler: CargoAddress | null;
    sede?: CargoSede | null;
    uses_sede_address?: boolean;
  }): void {
    destination.value = d.destination;
    pickup.value = d.pickup;
    agency.value = d.agency;
    handler.value = d.handler;
    sede.value = d.sede ?? null;
    usesSedeAddress.value = d.uses_sede_address ?? false;
  }

  async function load(cargoId: number): Promise<void> {
    loading.value = true;
    error.value = null;
    errorCode.value = null;
    clientName.value = "";
    resetAddresses();
    packages.value = [];
    if (airportChange.value && airportChange.value.cargoId !== cargoId) {
      airportChange.value = null;
    }
    try {
      const res = await cargoService.load(cargoId);
      if (!res.success || !res.data) {
        error.value = res.error ?? "Failed to load cargo shipment";
        errorCode.value = res.error_code ?? null;
        cargo.value = null;
        return;
      }
      cargo.value = res.data;

      // Parallelize the secondary lookups — they are independent.
      const [anag, pkgRes, addrRes] = await Promise.all([
        Number(res.data.id_cliente ?? 0) > 0
          ? anagraficaService.getById(Number(res.data.id_cliente))
          : Promise.resolve(null),
        packagesService.list(cargoId),
        cargoAddressesService.list(cargoId),
      ]);
      if (anag) clientName.value = String(anag.rag_soc ?? "");
      packages.value =
        pkgRes.success && pkgRes.data ? pkgRes.data.packages : [];
      if (addrRes.success && addrRes.data) applyAddresses(addrRes.data);
    } catch (err) {
      error.value = (err as Error).message;
      // The shared http client throws ApiError on non-2xx, carrying the
      // backend error_code. A 404 (missing) or 403 (soft-deleted stato='O'
      // / no access) is a permanent state, so surface the code — the page
      // uses it to show a "cannot open this cargo" notice without a retry.
      // Duck-type instead of `instanceof ApiError`: the bundler can end up
      // with two copies of the ApiError class (app vs shared chunk), which
      // makes instanceof silently false.
      const e = err as { status?: number; errorCode?: string };
      if (typeof e.status === "number") {
        errorCode.value =
          e.errorCode ?? (e.status === 404 ? "NOT_FOUND" : null);
      }
      cargo.value = null;
    } finally {
      loading.value = false;
    }
  }

  async function update(patch: Partial<Cargo>): Promise<boolean> {
    if (!id.value) return false;
    // Draft mode: buffer the edit + apply optimistically, do NOT persist.
    // Boxes call `update()` on blur exactly as before; the draft scope
    // (opened by ModalWrapper) transparently turns that into a buffered edit.
    if (draftActive.value) {
      cargo.value = { ...(cargo.value as Cargo), ...patch };
      draftPatch.value = { ...draftPatch.value, ...patch };
      return true;
    }
    // Guardado directo (campo de una caja de la pagina, al salir del campo): antes no pasaba por
    // cargoRules, que solo se aplicaban al confirmar un modal con borrador (H16d).
    const errors = validateDraft(
      patch,
      (f) => isFieldLocked(f as string),
      i18n.global.t as unknown as Translate,
    );
    if (Object.keys(errors).length > 0) {
      toasts.push("error", Object.values(errors)[0]);
      return false;
    }
    return persistUpdate(patch);
  }

  /**
   * Validate + persist the accumulated buffer in one shot.
   * Returns false (and keeps the draft open) when validation fails or the
   * backend rejects the patch, so the modal can stay open and show errors.
   */
  async function commitDraft(): Promise<boolean> {
    if (!draftActive.value) return true;
    const patch = draftPatch.value;
    if (Object.keys(patch).length === 0) {
      // Nothing changed — just close the scope.
      draftActive.value = false;
      draftSnapshot.value = null;
      return true;
    }
    const errors = validateDraft(
      patch,
      (f) => isFieldLocked(f as string),
      i18n.global.t as unknown as Translate,
    );
    if (Object.keys(errors).length > 0) {
      lastDraftErrors.value = errors;
      toasts.push("error", Object.values(errors)[0]);
      return false;
    }
    lastDraftErrors.value = {};
    const ok = await persistUpdate(patch);
    if (!ok) return false;
    draftActive.value = false;
    draftPatch.value = {};
    draftSnapshot.value = null;
    return true;
  }

  /** Discard the buffer: revert the optimistic view to the snapshot. */
  function discardDraft(): void {
    if (!draftActive.value) return;
    if (draftSnapshot.value) {
      cargo.value = { ...draftSnapshot.value };
    }
    draftActive.value = false;
    draftPatch.value = {};
    draftSnapshot.value = null;
    lastDraftErrors.value = {};
  }

  /**
   * Close the draft scope WITHOUT reverting to the snapshot. Used by the shared
   * FormModal when a custom-footer modal closes with a clean buffer (its saves
   * refresh via dedicated load() paths, so reverting would drop fresh data).
   * Mirrors the courier store's `clearDraft` for host-contract parity.
   */
  function clearDraft(): void {
    draftActive.value = false;
    draftPatch.value = {};
    draftSnapshot.value = null;
    lastDraftErrors.value = {};
  }

  const terminalOf = (column: (typeof AIRPORT_FIELDS)[number]): string =>
    addressAirport(
      (cargo.value as unknown as Record<string, unknown> | null)?.[column],
    );

  /**
   * La búsqueda de vuelos y los tramos express leen `terminal_*` del cargo, no la dirección: completa los que
   * estén vacíos con el aeropuerto de la presa y del destinatario.
   */
  async function fillMissingTerminals(): Promise<void> {
    const patch: Record<string, string> = {};
    const sources = [
      ["terminal_part", pickup.value],
      ["terminal_dest", destination.value],
    ] as const;
    for (const [column, address] of sources) {
      const iata = addressAirport(address?.dhl_airport);
      if (iata && !terminalOf(column)) patch[column] = iata;
    }
    if (Object.keys(patch).length) await persistUpdate(patch as Partial<Cargo>);
  }

  async function saveAddress(
    tipo: CargoAddressTipo,
    fields: Partial<CargoAddress>,
  ): Promise<boolean> {
    if (!id.value) return false;
    saving.value = true;
    const column =
      tipo === "P" ? "terminal_part" : tipo === "D" ? "terminal_dest" : null;
    const previous = addressAirport(
      (tipo === "P" ? pickup.value : destination.value)?.dhl_airport,
    );
    try {
      const r = await cargoAddressesService.upsert(id.value, tipo, fields);
      if (!r.success) {
        toasts.push("error", r.error ?? "Address save failed");
        return false;
      }
      toasts.push("success", i18n.global.t("cargo.toast.address_saved"));
      // Un aeropuerto nuevo en la dirección pasa a «Servizio e vettore». Si no cambia, se respeta el terminal
      // que el operador haya puesto a mano allí.
      const iata = addressAirport(fields.dhl_airport);
      if (column && iata && iata !== terminalOf(column)) {
        if (iata !== previous || !terminalOf(column)) {
          await persistUpdate({ [column]: iata } as Partial<Cargo>);
        }
      }
      // Después del terminal: una relectura fallida no puede dejarlo sin guardar.
      await refreshAddresses();
      return true;
    } catch (err) {
      toasts.push("error", (err as Error).message);
      return false;
    } finally {
      saving.value = false;
    }
  }

  /**
   * Relee la cabecera del cargo SIN marcar `loading` (la página sustituiría su contenido por el estado de carga y
   * cerraría los paneles de los tramos). La usa la ficha al cerrar un tramo: operar el tramo puede cambiar importes
   * del cargo.
   */
  async function refreshQuiet(): Promise<void> {
    const id = Number(cargo.value?.id ?? 0);
    if (!id) return;
    try {
      const res = await cargoService.load(id);
      if (res.success && res.data) cargo.value = res.data;
    } catch {
      /* silencioso: la ficha sigue mostrando lo último que tenía */
    }
  }

  async function refreshAddresses(): Promise<void> {
    if (!id.value) return;
    const r = await cargoAddressesService.list(id.value);
    // El cargo pudo cambiar mientras la petición volaba: no se pisa el de ahora con datos del anterior.
    if (r.success && r.data && id.value === r.data.cargo_id) {
      applyAddresses(r.data);
    }
  }

  /**
   * "Usa la dirección de la sede": archiva la presa propia para que el origen
   * vuelva a heredarse de sedi_interne (paridad spedy_form / spedyc_form).
   */
  async function useSedeAsOrigin(): Promise<boolean> {
    if (!id.value) return false;
    saving.value = true;
    try {
      const r = await cargoAddressesService.useSede(id.value);
      if (!r.success) {
        toasts.push("error", r.error ?? "Failed to set origin to sede");
        return false;
      }
      await refreshAddresses();
      toasts.push("success", i18n.global.t("cargo.toast.origin_sede"));
      return true;
    } catch (err) {
      toasts.push("error", (err as Error).message);
      return false;
    } finally {
      saving.value = false;
    }
  }

  /**
   * Relee el cargo y copia al estado SOLO las columnas indicadas. No se sustituye la fila entera: la relectura
   * tarda y el operador puede estar ya escribiendo en otro campo, cuyo valor local se perdería (los campos
   * leen del store con useFieldBinding).
   */
  async function mergeServerFields(keys: readonly string[]): Promise<void> {
    const cargoId = id.value;
    if (!cargoId) return;
    const res = await cargoService.load(cargoId);
    if (!res.success || !res.data || id.value !== cargoId || !cargo.value) {
      return;
    }
    const fresh = res.data as unknown as Record<string, unknown>;
    const picked = Object.fromEntries(
      keys.filter((k) => k in fresh).map((k) => [k, fresh[k]]),
    );
    cargo.value = { ...cargo.value, ...picked } as Cargo;
    if (draftActive.value && draftSnapshot.value) {
      draftSnapshot.value = { ...draftSnapshot.value, ...picked } as Cargo;
    }
  }

  async function refreshPackages(): Promise<void> {
    const cargoId = id.value;
    if (!cargoId) return;
    const r = await packagesService.list(cargoId);
    if (r.success && r.data && id.value === cargoId) {
      packages.value = r.data.packages;
    }
    // Los totales del cabecera quedan desfasados en `cargo.value` hasta recargar la página: se releen solo
    // esos campos para que las tarjetas que los leen (CargoMisureCard) se actualicen sin recargar.
    await mergeServerFields(PACKAGE_DERIVED_FIELDS);
  }

  /**
   * Tras guardar un aeropuerto relee las direcciones: de ellas depende la lista de terminales (país de
   * presa/destino) y el origen/destino que pinta la ficha.
   */
  async function refreshAfterAirportChange(): Promise<void> {
    await refreshAddresses();
  }

  /**
   * Persist the edited package buffer (colli) against the server state.
   *
   * Cargo has NO bulk-replace endpoint (unlike express `ajax_shipment_packages`):
   * `ajax_cargo_packages` only exposes add / patch / delete one-at-a-time.
   * So we diff the buffer against `packages.value` and issue the minimal set
   * of calls, in this order so a mid-way failure never loses data:
   *   1) rows WITHOUT id                 → add
   *   2) rows WITH id present in buffer  → patch (always, simplest + safe)
   *   3) server rows missing from buffer → delete (soft-delete, stato='O')
   *
   * Las filas nuevas deben traer peso > 0: el servidor lo rechaza
   * (`validate_add_params`) y NO se envía `allow_placeholder` para no crear
   * bultos sin peso. Se valida antes de tocar nada.
   *
   * This is BD-only — no courier APIs are touched. On success AND on any
   * failure we reload to re-sync the UI with whatever did persist.
   */
  async function savePackages(
    rows: Array<Partial<CargoPackage> & { id?: number | string }>,
  ): Promise<boolean> {
    if (!id.value) return false;
    const serverIds = new Set(
      packages.value
        .map((p) => String(p.id))
        .filter((x) => x && x !== "undefined"),
    );
    const isExisting = (r: { id?: number | string }): boolean => {
      const pid = String(r.id ?? "");
      return !!pid && serverIds.has(pid);
    };

    if (hasNewRowWithoutWeight(rows, isExisting)) {
      toasts.push(
        "error",
        i18n.global.t("cargo.toast.package_weight_required"),
      );
      return false;
    }

    saving.value = true;
    try {
      const bufferIds = new Set(
        rows.map((r) => String(r.id)).filter((x) => x && x !== "undefined"),
      );

      // 1) Adds + 2) Updates.
      const toAdd = rows.filter((r) => !isExisting(r));
      const toUpdate = rows.filter((r) => isExisting(r));
      for (const r of [...toAdd, ...toUpdate]) {
        const payload: Partial<CargoPackage> = {
          n_collo: r.n_collo,
          peso: r.peso,
          dim_a: r.dim_a,
          dim_l: r.dim_l,
          dim_p: r.dim_p,
          stackable: r.stackable,
          turnable: r.turnable,
        };
        if (isExisting(r)) {
          const res = await packagesService.update(Number(r.id), payload);
          if (!res.success) {
            toasts.push("error", res.error ?? "Package update failed");
            await refreshPackages();
            return false;
          }
        } else {
          const res = await packagesService.add(id.value, payload);
          if (!res.success) {
            toasts.push("error", res.error ?? "Package add failed");
            await refreshPackages();
            return false;
          }
        }
      }

      // 3) Deletes: server rows no longer in the buffer.
      for (const p of packages.value) {
        const pid = String(p.id);
        if (pid && !bufferIds.has(pid)) {
          const res = await packagesService.remove(Number(p.id));
          if (!res.success) {
            toasts.push("error", res.error ?? "Package delete failed");
            await refreshPackages();
            return false;
          }
        }
      }

      await refreshPackages();
      toasts.push("success", i18n.global.t("cargo.toast.packages_saved"));
      return true;
    } catch (err) {
      toasts.push("error", (err as Error).message);
      await refreshPackages();
      return false;
    } finally {
      saving.value = false;
    }
  }

  return {
    refreshQuiet,
    cargo,
    packages,
    destination,
    pickup,
    agency,
    handler,
    sede,
    usesSedeAddress,
    loading,
    saving,
    creating,
    error,
    errorCode,
    id,
    clientName,
    create,
    load,
    update,
    saveAddress,
    fillMissingTerminals,
    useSedeAsOrigin,
    refreshAddresses,
    refreshPackages,
    refreshAfterAirportChange,
    airportChange,
    dismissAirportChange,
    syncLegTerminal,
    savePackages,
    // Direct persist (bypasses the draft buffer). Used by money fields that
    // must convert + persist immediately on blur, like the legacy FldUpdSpc —
    // buffering a target-currency value in the optimistic draft would show a
    // double-converted amount in the other boxes.
    persistUpdate,
    // Draft scope (edit-in-buffer + Save)
    draftActive,
    draftPatch,
    draftSnapshot,
    lastDraftErrors,
    isDraftDirty,
    beginDraft,
    commitDraft,
    discardDraft,
    clearDraft,
  };
});
