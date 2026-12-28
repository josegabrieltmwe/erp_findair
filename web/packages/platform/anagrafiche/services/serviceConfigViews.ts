/**
 * Vistas guardadas de «Servicios y tarifas». Viven en el navegador (localStorage):
 * no se comparten entre usuarios ni entre ordenadores. Cada vista guarda los
 * filtros tal como van en la dirección de la página.
 */
import { fromQuery, toQuery, type FilterQuery, type ServiceFilters } from './serviceConfigFilters';

export interface SavedView {
  name: string;
  query: FilterQuery;
}

export const VIEWS_KEY = 'tmwe:listini-views';

export function loadViews(): SavedView[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(VIEWS_KEY) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(
      (v): v is SavedView => typeof v?.name === 'string' && typeof v?.query === 'object' && v.query !== null,
    );
  } catch {
    return [];
  }
}

function store(views: SavedView[]): SavedView[] {
  const sorted = [...views].sort((a, b) => a.name.localeCompare(b.name));
  try {
    localStorage.setItem(VIEWS_KEY, JSON.stringify(sorted));
  } catch {
    // Sin almacenamiento (modo privado, cuota): la vista dura lo que la pantalla.
  }
  return sorted;
}

/** Guardar con un nombre ya usado sustituye esa vista. */
export function saveView(views: SavedView[], name: string, filters: ServiceFilters): SavedView[] {
  const clean = name.trim().slice(0, 60);
  if (!clean) return views;
  return store([...views.filter((v) => v.name !== clean), { name: clean, query: toQuery(filters) }]);
}

export function renameView(views: SavedView[], from: string, to: string): SavedView[] {
  const clean = to.trim().slice(0, 60);
  const view = views.find((v) => v.name === from);
  if (!clean || !view || clean === from) return views;
  return store([...views.filter((v) => v.name !== from && v.name !== clean), { ...view, name: clean }]);
}

export function removeView(views: SavedView[], name: string): SavedView[] {
  return store(views.filter((v) => v.name !== name));
}

export function viewFilters(view: SavedView): ServiceFilters {
  return fromQuery(view.query);
}
