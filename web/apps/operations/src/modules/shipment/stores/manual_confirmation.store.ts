import { computed, ref } from "vue";
import { defineStore } from "pinia";
import {
  manualConfirmationService,
  type ManualConfirmation,
  type ManualConfirmationDecision,
  type ManualConfirmationResponse,
  type ShipmentPiece,
  type SupplierOfferInfo,
} from "@shipment/services/manual_confirmation.service";

/**
 * Estado de la confirmación manual de la expedición abierta (proveedores que solo cotizan: Agora): estado, datos
 * de la oferta y referencias por bulto. Una sola petición GET alimenta la tarjeta resumen de la ficha y el modal
 * `supplier_confirmation` (antes eran tres tarjetas con tres peticiones).
 */
const ERROR_KEYS: Record<string, string> = {
  AWB_INVALID: "error_awb",
  REFUND_FAILED: "error_refund",
};

const PIECE_ERROR_KEYS: Record<string, string> = {
  REF_INVALID: "error_invalid",
  REF_DUPLICATED: "error_duplicated",
  REF_EQUALS_AWB: "error_equals_awb",
};

export const useManualConfirmationStore = defineStore(
  "shipment_manual_confirmation",
  () => {
    const shipmentId = ref(0);
    const confirmation = ref<ManualConfirmation | null>(null);
    const canResolve = ref(false);
    const canChangeAwb = ref(false);
    const refund = ref<string | null>(null);
    const pieces = ref<ShipmentPiece[]>([]);
    const offer = ref<SupplierOfferInfo | null>(null);
    const saving = ref<
      ManualConfirmationDecision["decision"] | "piece_refs" | null
    >(null);
    const errorKey = ref<string | null>(null);
    const pieceErrorKey = ref<string | null>(null);

    /** La tarjeta resumen solo existe si hay algo que mostrar (igual que antes: solo proveedores de confirmación manual). */
    const applicable = computed(
      () => !!confirmation.value || pieces.value.length > 0 || !!offer.value,
    );

    function apply(
      data: NonNullable<ManualConfirmationResponse["data"]>,
    ): void {
      confirmation.value = data.confirmation;
      canResolve.value = data.can_resolve;
      canChangeAwb.value = data.can_change_awb ?? false;
      refund.value = data.refund ?? null;
      pieces.value = data.pieces ?? [];
      offer.value = data.offer ?? null;
    }

    function reset(): void {
      confirmation.value = null;
      canResolve.value = false;
      canChangeAwb.value = false;
      refund.value = null;
      pieces.value = [];
      offer.value = null;
      saving.value = null;
      errorKey.value = null;
      pieceErrorKey.value = null;
    }

    async function load(id: number): Promise<void> {
      shipmentId.value = id;
      reset();
      if (!id) return;
      try {
        const res = await manualConfirmationService.get(id);
        // Otra expedición pudo abrirse mientras llegaba la respuesta.
        if (shipmentId.value !== id || !res.data) return;
        apply(res.data);
      } catch {
        // Sin el estado no se muestra nada; la ficha sigue funcionando.
      }
    }

    /** Confirmar, rechazar o corregir el AWB. Devuelve true si el API lo aplicó. */
    async function resolve(
      decision: ManualConfirmationDecision["decision"],
      payload: { awb: string; client_message: string; note: string },
    ): Promise<boolean> {
      const id = shipmentId.value;
      if (!id) return false;
      saving.value = decision;
      errorKey.value = null;
      try {
        const res = await manualConfirmationService.resolve(id, {
          decision,
          ...payload,
        });
        if (res.success && res.data) {
          // La respuesta de una decisión no trae la oferta: se conserva la ya cargada.
          const keepOffer = offer.value;
          apply(res.data);
          offer.value ??= keepOffer;
          return true;
        }
        const code = (res as { error_code?: string }).error_code ?? "";
        errorKey.value = ERROR_KEYS[code] ?? "error";
      } catch (e) {
        const code = (e as { errorCode?: string }).errorCode ?? "";
        errorKey.value = ERROR_KEYS[code] ?? "error";
      } finally {
        saving.value = null;
      }
      return false;
    }

    /** Guarda las referencias de Agora por bulto. Devuelve true si el API las aplicó. */
    async function savePieceRefs(
      refs: Record<number, string>,
    ): Promise<boolean> {
      const id = shipmentId.value;
      if (!id) return false;
      saving.value = "piece_refs";
      pieceErrorKey.value = null;
      try {
        const res = await manualConfirmationService.savePieceRefs(id, refs);
        if (res.success && res.data) {
          pieces.value = res.data.pieces;
          return true;
        }
        const code = (res as { error_code?: string }).error_code ?? "";
        pieceErrorKey.value = PIECE_ERROR_KEYS[code] ?? "error";
      } catch (e) {
        const code = (e as { errorCode?: string }).errorCode ?? "";
        pieceErrorKey.value = PIECE_ERROR_KEYS[code] ?? "error";
      } finally {
        saving.value = null;
      }
      return false;
    }

    return {
      shipmentId,
      confirmation,
      canResolve,
      canChangeAwb,
      refund,
      pieces,
      offer,
      saving,
      errorKey,
      pieceErrorKey,
      applicable,
      load,
      resolve,
      savePieceRefs,
    };
  },
);
