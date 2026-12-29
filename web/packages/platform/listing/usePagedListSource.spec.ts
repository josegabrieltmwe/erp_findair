import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { usePagedListSource } from "./usePagedListSource";

describe("usePagedListSource", () => {
  it("expone las filas con id numérico: el propio o la posición global", () => {
    const rows = ref<{ public_id: string; id?: number }[]>([
      { public_id: "a" },
      { public_id: "b" },
    ]);
    const page = ref(3);
    const s = usePagedListSource({
      rows,
      total: ref(60),
      page,
      perPage: ref(25),
      reload: vi.fn(),
    });
    expect(s.rows.map((r) => r.id)).toEqual([51, 52]);
    expect(s.total).toBe(60);
    expect(s.rowOf(52)?.public_id).toBe("b");
    rows.value = [{ public_id: "x", id: 7 }];
    expect(s.rows[0].id).toBe(7);
  });

  it("cambiar de página escribe el ref; cambiar el tamaño vuelve a la 1 (recarga si ya estaba)", async () => {
    const page = ref(1);
    const perPage = ref(25);
    const reload = vi.fn();
    const s = usePagedListSource({
      rows: ref([]),
      total: ref(0),
      page,
      perPage,
      reload,
    });
    await s.loadPage(2);
    expect(page.value).toBe(2);
    s.setPerPage(50);
    expect(perPage.value).toBe(50);
    expect(page.value).toBe(1);
    expect(reload).not.toHaveBeenCalled();
    s.setPerPage(100);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
