import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { createI18n } from "vue-i18n";
import { createPinia, setActivePinia } from "pinia";

/**
 * «Restablecer AWB» solo vacía el AWB en el ERP: el envío sigue vivo en el transportista (caso real: UPS 1Z09…150).
 * El diálogo debe avisarlo y ofrecer «Anular en el transportista» sin restablecer por detrás.
 */
const reset = vi.fn();
vi.mock("@shipment/services/awb.service", () => ({
  awbService: { reset: (...a: unknown[]) => reset(...a) },
}));

import AwbResetDialog from "./AwbResetDialog.vue";

const MESSAGES = {
  shipment: {
    awb: {
      reset_dialog_title: "T",
      reset_dialog_body: "B",
      reset_dialog_note: "N",
      reset_confirm: "OK",
      reset_dialog_warning: "AVISO NO ANULA",
      reset_dialog_cancel_instead: "ANULAR",
    },
  },
  common: { cancel: "Cancel" },
};

function mountDialog() {
  setActivePinia(createPinia());
  return mount(AwbResetDialog, {
    props: { modelValue: true, awb: "1Z0", shipmentId: 7 },
    global: {
      plugins: [
        createVuetify({ components, directives }),
        createI18n({ legacy: false, locale: "es", messages: { es: MESSAGES } }),
      ],
      stubs: {
        AppDialog: { template: "<div><slot /><slot name='actions' /></div>" },
      },
    },
    attachTo: document.body,
  });
}

describe("AwbResetDialog", () => {
  it("avisa de que no se anula en el transportista", () => {
    const w = mountDialog();
    expect(w.find('[data-testid="awb-reset-warning"]').text()).toContain(
      "AVISO NO ANULA",
    );
  });

  it("el botón de anular emite cancel-at-courier y NO restablece", async () => {
    const w = mountDialog();
    await w.find('[data-testid="awb-reset-cancel-instead"]').trigger("click");
    await flushPromises();
    expect(w.emitted("cancel-at-courier")).toHaveLength(1);
    expect(w.emitted("update:modelValue")?.[0]).toEqual([false]);
    expect(reset).not.toHaveBeenCalled();
    expect(w.emitted("reset-done")).toBeUndefined();
  });
});
