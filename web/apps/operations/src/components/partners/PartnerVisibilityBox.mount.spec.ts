import { flushPromises, shallowMount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import PartnerVisibilityBox from "./PartnerVisibilityBox.vue";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));

type Vm = {
  mergedPartnerItems: { id: number }[];
  isVisible: (id: number) => boolean;
};

async function mountWith(partners: number[]) {
  const list = vi.fn().mockResolvedValue({
    success: true,
    data: {
      partners: partners.map((id) => ({
        role: "show1",
        anagrafica_id: id,
        rag_soc: "",
      })),
      available_slots: 1,
      can_add: true,
    },
  });
  const wrapper = shallowMount(PartnerVisibilityBox, {
    props: {
      entityId: 10,
      service: { list, add: vi.fn(), remove: vi.fn() },
      notify: vi.fn(),
    },
  });
  await flushPromises();
  return { vm: wrapper.vm as unknown as Vm, list };
}

describe("PartnerVisibilityBox", () => {
  it("offers TMWE Italia without searching", async () => {
    const { vm, list } = await mountWith([]);
    expect(list).toHaveBeenCalledWith(10);
    expect(vm.mergedPartnerItems.map((i) => i.id)).toEqual([1]);
    expect(vm.isVisible(1)).toBe(false);
  });

  it("marks a partner that already has access", async () => {
    const { vm } = await mountWith([1]);
    expect(vm.isVisible(1)).toBe(true);
  });
});
