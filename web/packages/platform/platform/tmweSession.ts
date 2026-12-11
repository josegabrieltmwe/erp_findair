/**
 * Lectura del bootstrap de sesión (`window.__TMWE_OPERATIONS__`, lo fija
 * `bootstrapBff` a partir de `/bff/auth/session`).
 *
 * `isTmwe` es el del usuario REAL: el BFF guarda el contexto del login y no lo
 * cambia al suplantar (AuthController::session / ImpersonationController), así
 * que sigue siendo true mientras el personal TMWE trabaja como otro partner.
 */
export interface UserImpersonationInfo {
  actor: { name: string; username: string };
  target: { id: number; name: string; anagrafica_id: number };
  started_at: number;
  expires_at: number;
}

interface OpsBootstrapLike {
  isTmwe?: boolean;
  impersonating?: boolean;
  userImpersonation?: (UserImpersonationInfo & { active?: boolean }) | null;
}

function bootstrap(): OpsBootstrapLike | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { __TMWE_OPERATIONS__?: OpsBootstrapLike }).__TMWE_OPERATIONS__;
}

/** El usuario autenticado (no el suplantado) es personal TMWE. */
export function isRealTmweUser(): boolean {
  return bootstrap()?.isTmwe === true;
}

/**
 * TMWE viendo como TMWE (sin suplantar a ningun partner ahora mismo). Para
 * pantallas de autoservicio de partner (N15, collaudo 16/11): el backend las
 * rechaza siempre a TMWE con su propia anagrafica, suplante o no es lo que
 * decide si TMWE puede llegar a usarlas.
 */
export function isTmweWithoutImpersonation(): boolean {
  return isRealTmweUser() && bootstrap()?.impersonating !== true;
}

/**
 * `view_mode` de los listados (api_courier_shipments / api_cargo_shipments).
 * `erp` = el personal TMWE ve toda su red; sin él el API filtra por la
 * anagrafica del usuario (b2b). Suplantando NO se envía: el operador quiere
 * ver lo que ve el partner suplantado.
 */
export function listViewMode(): 'erp' | undefined {
  const b = bootstrap();
  return b?.isTmwe === true && b.impersonating !== true ? 'erp' : undefined;
}

/** Suplantación de USUARIO en curso (el personal TMWE trabaja como un usuario concreto), o null. */
export function userImpersonation(): UserImpersonationInfo | null {
  return bootstrap()?.userImpersonation ?? null;
}

export function isUserImpersonation(): boolean {
  return userImpersonation() !== null;
}

/**
 * Puede ofrecer «suplantar usuario»: personal TMWE REAL y sin otra suplantación de usuario en curso. Durante una
 * suplantación `isTmwe` ya es el del suplantado (false), así que basta con isRealTmweUser(); se comprueba aparte
 * por claridad y para que no dependa de ese detalle.
 */
export function canStartUserImpersonation(): boolean {
  return isRealTmweUser() && !isUserImpersonation();
}
