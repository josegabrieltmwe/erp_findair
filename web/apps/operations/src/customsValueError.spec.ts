import { describe, expect, it } from "vitest";
// Ruta relativa, como en userError.spec.ts.
import { userError } from "../../../packages/platform/utils/apiError";
import de from "./locales/de.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import itLocale from "./locales/it.json";
import nl from "./locales/nl.json";

/** Cuerpo de `full_shipment_label_generator` sin valor de aduana: HTTP 200, mensaje solo en español. */
const body = {
  success: false,
  error: { code: "CUSTOMS_VALUE_REQUIRED", message: "Falta el valor de aduana (dogana_imp)" },
  error_code: "CUSTOMS_VALUE_REQUIRED",
  message: "Falta el valor de aduana (dogana_imp)",
  destination_country: "US",
};

describe("userError: falta el valor de aduana", () => {
  it.each(Object.entries({ de, en, es, it: itLocale, nl }))(
    "muestra el texto y la indicación en %s, no el del servidor",
    (_, locale) => {
      const errors = locale.errors as unknown as Record<string, Record<string, string>>;
      const dict: Record<string, string> = {
        "errors.api.CUSTOMS_VALUE_REQUIRED": errors.api.CUSTOMS_VALUE_REQUIRED,
        "errors.hint.CUSTOMS_VALUE_REQUIRED": errors.hint.CUSTOMS_VALUE_REQUIRED,
      };
      const e = userError(body, { te: (k) => !!dict[k], t: (k) => dict[k] ?? k });

      expect(e.message).toBe(errors.api.CUSTOMS_VALUE_REQUIRED);
      expect(e.hint).toBe(errors.hint.CUSTOMS_VALUE_REQUIRED);
    },
  );
});
