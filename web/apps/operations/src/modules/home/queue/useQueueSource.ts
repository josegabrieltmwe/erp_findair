import { onMounted, reactive } from "vue";
import { useI18n } from "vue-i18n";
import type { ListSource } from "@shared/listing/types";

const PER_PAGE = 25;

/** `ListSource` paginado sobre una consulta del API; la cola solo se pide al abrirla. */
export function useQueueSource<TRow>(
  fetch: (page: number, perPage: number) => Promise<{ rows: TRow[]; total: number }>,
): ListSource<TRow> {
  const { t } = useI18n();
  let latest = 0;
  async function load(): Promise<void> {
    const mine = ++latest;
    source.loading = true;
    source.error = null;
    try {
      const res = await fetch(source.page, source.perPage);
      if (mine !== latest) return;
      // La última página puede quedarse vacía tras una acción: se vuelve a la anterior.
      if (!res.rows.length && res.total > 0 && source.page > 1) {
        source.page -= 1;
        return load();
      }
      source.rows = res.rows;
      source.total = res.total;
    } catch (e) {
      if (mine === latest) source.error = e instanceof Error ? e.message : t("errors.load");
    } finally {
      if (mine === latest) source.loading = false;
    }
  }
  const source = reactive({
    total: 0,
    rows: [] as TRow[],
    loading: false,
    error: null as string | null,
    page: 1,
    perPage: PER_PAGE,
    sort: "",
    sortDir: "ASC" as "ASC" | "DESC",
    async loadPage(page: number) {
      source.page = page;
      await load();
    },
    async loadMore() {},
    async refresh() {
      await load();
    },
    setSort() {},
    setPerPage(n: number) {
      source.perPage = n;
      source.page = 1;
    },
  }) as unknown as ListSource<TRow>;
  onMounted(() => void load());
  return source;
}
