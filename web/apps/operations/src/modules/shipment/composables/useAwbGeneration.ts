import { ref, computed } from "vue";
import { useI18n } from "vue-i18n";
import { useToastStore } from "@shipment/stores/toast.store";
import {
  userError,
  apiErrorDetails,
  type UserError,
} from "@shared/utils/apiError";
import {
  labelsService,
  type ValidationIssue,
  type RequirementIssue,
} from "@shipment/services/labels.service";
import { contactFallbackText, fallbacksToIssues } from "./contactFallback";

/**
 * Courier AWB generation flow (pre-flight validation + booking), extracted from
 * ServizioCard. Owns the confirm dialog's state and the ship-date preview.
 * Behaviour is unchanged.
 *
 * @param shipmentId  reactive getter for the current shipment id
 * @param shipDateRaw reactive getter for the raw `data_sped0` value
 * @param onGenerated called with the new tracking number once booking succeeds
 *                    (the card wires this to the success-dialog hand-off)
 */
export function useAwbGeneration(
  shipmentId: () => number,
  shipDateRaw: () => string,
  onGenerated: (tracking: string) => void,
) {
  const { t, te } = useI18n();
  const toasts = useToastStore();
  const i18n = {
    t: (key: string, named?: Record<string, unknown>) =>
      named ? t(key, named) : t(key),
    te: (key: string) => te(key),
  };

  const dialogOpen = ref(false);
  const generating = ref(false);

  // Pre-flight validation, run automatically when the confirm dialog opens.
  const validating = ref(false);
  const errors = ref<ValidationIssue[]>([]);
  const warnings = ref<ValidationIssue[]>([]);
  const hasBlockingErrors = computed<boolean>(() => errors.value.length > 0);

  // Fallo de la RESERVA (el courier la rechazo o no contesto). Se muestra dentro del dialogo, donde mira el operador,
  // con el motivo, que hacer y el detalle para soporte; antes era un toast de 4 s en una esquina que se perdia.
  const bookingError = ref<UserError | null>(null);

  /** Aviso con codigo (p. ej. peso por bulto): texto traducido con sus datos; si no, el del servidor. */
  function issueText(issue: ValidationIssue): string {
    const contact = contactFallbackText(issue.code, issue.params, i18n);
    if (contact) return contact;
    const key = issue.code ? `errors.api.${issue.code}` : "";
    return key && te(key) ? t(key, issue.params ?? {}) : issue.message;
  }
  /** Incidencias `REQ_*` del API como avisos del dialogo, con el lado (origen/destino) en el idioma de la UI. */
  function requirementsToIssues(
    list: RequirementIssue[] | undefined,
  ): ValidationIssue[] {
    return (list ?? []).map((r) => ({
      category: "requirements",
      field_id: r.field,
      severity: r.severity,
      code: r.code,
      message: r.message,
      params: {
        ...(r.params ?? {}),
        side: t(`shipment.awb.req_side_${r.side}`),
      },
    }));
  }
  function localize(list: ValidationIssue[] | undefined): ValidationIssue[] {
    return (list ?? []).map((i) => ({ ...i, message: issueText(i) }));
  }

  // Re-implements the backend's `validate_and_adjust_shipment_date` heuristic
  // in JS so the operator sees up-front whether the date will be adjusted.
  const shipDateAdjusted = computed<boolean>(() => {
    const raw = shipDateRaw();
    if (!raw) return true;
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return true;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(dt.getTime())) return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dt.getTime() < today.getTime();
  });

  const shipDateLabel = computed<string>(() => {
    const raw = shipDateRaw();
    if (!raw) return "—";
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return raw;
    return `${m[3]}/${m[2]}/${m[1]}`;
  });

  /**
   * Open the confirm dialog and kick off pre-flight validation. Callers pass
   * whether a courier is assigned (guard: no fornitore → warn, don't open).
   */
  function confirm(hasCourier: boolean): void {
    if (!hasCourier) {
      toasts.push("warning", t("shipment.awb.toast_assign_fornitore_first"));
      return;
    }
    bookingError.value = null;
    dialogOpen.value = true;
    void runValidation();
  }

  async function runValidation(): Promise<void> {
    const sid = shipmentId();
    if (!sid) return;
    validating.value = true;
    errors.value = [];
    warnings.value = [];
    try {
      const r = await labelsService.validate(sid);
      if (!r.success) {
        // A failed validation call itself is treated as a blocking error.
        errors.value = [
          {
            category: "system",
            severity: "error",
            message: r.error ?? t("shipment.awb.val_check_failed"),
          },
        ];
        return;
      }
      errors.value = localize(r.errors);
      warnings.value = localize(r.warnings);
    } catch (e) {
      errors.value = [
        {
          category: "system",
          severity: "error",
          message: (e as Error).message,
        },
      ];
    } finally {
      validating.value = false;
    }
  }

  async function generate(): Promise<void> {
    const sid = shipmentId();
    if (!sid) return;
    generating.value = true;
    bookingError.value = null;
    try {
      // Note: test/prod is NOT chosen here. The backend derives it from the
      // courier account's `testing` flag (set by the system admin); the operator
      // never picks the sandbox per booking.
      const r = await labelsService.generateCourierLabel(sid, {
        force_courier: true,
        convert_to_jpg: true,
      });

      if (!r.success) {
        // Respuesta 200 con success:false (contrato antiguo del endpoint).
        bookingError.value = userError(
          r,
          i18n,
          t("shipment.awb.toast_generate_failed"),
        );
        return;
      }

      const data = r.data;
      if (!data || !data.master_tracking_number) {
        // Backend reported success but the worker timed out / responded empty
        // (the controller logs this as labels_count:0). Surface it explicitly
        // instead of silently closing the dialog.
        toasts.push("warning", t("shipment.awb.toast_courier_timeout"));
        return;
      }

      toasts.push(
        "success",
        t("shipment.awb.toast_awb_generated", {
          tracking: data.master_tracking_number,
        }),
      );
      // Constancia de lo que viajó al courier en lugar de los datos ausentes (nunca bloqueó la reserva).
      for (const issue of localize(fallbacksToIssues(data.contact_fallbacks))) {
        if (issue.message) toasts.push("warning", issue.message);
      }
      // Datos que el fornitore podria rechazar la proxima vez (modo aviso del API).
      for (const issue of localize(
        requirementsToIssues(data.requirements_warnings),
      )) {
        if (issue.message) toasts.push("warning", issue.message);
      }
      dialogOpen.value = false;
      onGenerated(data.master_tracking_number);
    } catch (e) {
      // Faltan datos que el fornitore exige (422 SHIPMENT_REQUIREMENTS_MISSING o Forward Air): la lista, en el dialogo.
      const missing = apiErrorDetails(e).requirements_missing as
        | RequirementIssue[]
        | undefined;
      if (Array.isArray(missing) && missing.length > 0) {
        errors.value = localize(requirementsToIssues(missing));
        return;
      }
      // 422 rechazo del courier, 503 sin respuesta, 500 fallo interno: el mismo bloque en el dialogo.
      bookingError.value = userError(
        e,
        i18n,
        t("shipment.awb.toast_generate_failed"),
      );
    } finally {
      generating.value = false;
    }
  }

  /** Copia el detalle tecnico (codigo, mensaje del courier, request_id) para pasarlo a soporte. */
  async function copyBookingErrorDetails(): Promise<void> {
    const text = bookingError.value?.technical;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toasts.push("success", t("shipment.awb.booking_error.copied"));
    } catch {
      toasts.push("warning", t("shipment.awb.booking_error.copy_failed"));
    }
  }

  return {
    dialogOpen,
    generating,
    validating,
    errors,
    warnings,
    hasBlockingErrors,
    bookingError,
    copyBookingErrorDetails,
    shipDateAdjusted,
    shipDateLabel,
    confirm,
    generate,
  };
}
