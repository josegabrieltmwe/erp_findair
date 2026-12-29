/**
 * Adaptador `ListSource` para listados con paginado de servidor que guardan su propio estado
 * (`rows`, `total`, `page`, `perPage` como refs) y ya cargan al cambiar `page`.
 *
 * Es el patrón de las pantallas de cobros (recargos, autorizaciones, pagos online, facturas pendientes…): hasta ahora
 * pintaban un `<v-table>` con `<v-pagination>` propio. Con este adaptador usan el MISMO `ListingDataView` que cargo,
 * envíos y facturas (cabecera fija, paginador, tamaño de página, estados de carga) sin tocar su lógica de carga.
 *
 *   const source = usePagedListSource({ rows, total, page, perPage, loading, reload: load });
 *   <ListingDataView :source="source" mode="paginated" … @row-click="(r) => open(source.rowOf(r.id))" />
 *
 * Solo modo paginado (no acumula filas para el scroll infinito). Las filas se exponen con un `id` numérico: el suyo si
 * lo tienen y es un número; si no (p. ej. `public_id` en texto) la posición dentro del conjunto filtrado.
 */
import { computed, type Ref } from 'vue';
import type { ListSource } from './types';

export interface PagedListOptions<TRow> {
  rows: Ref<TRow[]>;
  total: Ref<number>;
  page: Ref<number>;
  perPage: Ref<number>;
  loading?: Ref<boolean>;
  error?: Ref<string | null>;
  /** Recarga la página actual (se usa al cambiar el tamaño de página estando ya en la 1). */
  reload: () => void | Promise<void>;
}

export type PagedRow<TRow> = TRow & { id: number };

export interface PagedListSource<TRow> extends ListSource<PagedRow<TRow>> {
  /** Fila original a partir del `id` numérico del listado. */
  rowOf: (id: number) => TRow | undefined;
}

export function usePagedListSource<TRow extends object>(options: PagedListOptions<TRow>): PagedListSource<TRow> {
  const { rows, total, page, perPage, reload } = options;

  const listRows = computed<PagedRow<TRow>[]>(() =>
    rows.value.map((r, i) => {
      const own = (r as { id?: unknown }).id;
      const id = typeof own === 'number' ? own : (page.value - 1) * perPage.value + i + 1;
      return { ...r, id } as PagedRow<TRow>;
    }),
  );

  const source = {
    get total() {
      return total.value;
    },
    get rows() {
      return listRows.value;
    },
    get loading() {
      return options.loading?.value ?? false;
    },
    get error() {
      return options.error?.value ?? null;
    },
    get page() {
      return page.value;
    },
    get perPage() {
      return perPage.value;
    },
    sort: '',
    sortDir: 'ASC' as const,
    loadPage: async (p: number) => {
      page.value = p;
    },
    loadMore: async () => undefined,
    refresh: async () => {
      await reload();
    },
    setSort: () => undefined,
    setPerPage: (n: number) => {
      perPage.value = n;
      if (page.value !== 1) page.value = 1;
      else void reload();
    },
    rowOf: (id: number) => {
      const i = listRows.value.findIndex((r) => r.id === id);
      return i === -1 ? undefined : rows.value[i];
    },
  };
  return source as PagedListSource<TRow>;
}
