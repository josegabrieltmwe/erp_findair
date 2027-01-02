import { describe, it, expect, vi, beforeEach } from "vitest";
import { defineComponent, h, ref, nextTick } from "vue";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const list = vi.fn();
vi.mock("@shared/services/chat.service", () => ({
  chatService: {
    list: (...a: unknown[]) => list(...a),
    unreadCounter: vi.fn(),
  },
}));

import { useRecordChatUnread } from "@shared/detail/useRecordChatUnread";

function host(id: ReturnType<typeof ref<number | null>>) {
  let unread!: { value: number };
  const C = defineComponent({
    setup() {
      unread = useRecordChatUnread(id, "express");
      return () => h("div");
    },
  });
  mount(C);
  return () => unread.value;
}

describe("useRecordChatUnread", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    list.mockReset();
  });

  it("usa los no leídos del propio registro, no el contador global", async () => {
    list.mockResolvedValue({
      success: true,
      data: { messages: [], total: 0, unread: 0 },
    });
    const get = host(ref<number | null>(1001095610));
    await flushPromises();
    expect(list).toHaveBeenCalledWith(1001095610, "express");
    expect(get()).toBe(0);
  });

  it("muestra los mensajes sin leer del registro y se actualiza al cambiar de registro", async () => {
    list.mockResolvedValueOnce({
      success: true,
      data: { messages: [], total: 3, unread: 3 },
    });
    const id = ref<number | null>(1);
    const get = host(id);
    await flushPromises();
    expect(get()).toBe(3);
    list.mockResolvedValueOnce({
      success: true,
      data: { messages: [], total: 0, unread: 0 },
    });
    id.value = 2;
    await nextTick();
    await flushPromises();
    expect(get()).toBe(0);
  });

  it("sin registro no pide nada", async () => {
    const get = host(ref<number | null>(null));
    await flushPromises();
    expect(list).not.toHaveBeenCalled();
    expect(get()).toBe(0);
  });
});
