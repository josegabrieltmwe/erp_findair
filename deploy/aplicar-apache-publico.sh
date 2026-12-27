#!/usr/bin/env bash
# Sirve las pantallas públicas de la SPA (oferta, QR de COD, documento AWB, aduanas) desde los dominios de cliente.
# Ejecutar con sudo desde una terminal propia (el `!` de Claude Code no puede pedir la contraseña):
#
#   sudo bash /var/www/sandbox/erp_findair/deploy/aplicar-apache-publico.sh sandbox       # sandbox.findair.it
#   sudo bash /var/www/prod/erp/deploy/aplicar-apache-publico.sh produccion               # findair.it, findair.net y partners
#   sudo bash <ruta>/aplicar-apache-publico.sh quitar-sandbox|quitar-produccion           # revierte
#
# Qué hace: copia deploy/apache/findair-public-spa.conf a /etc/apache2/ y, en cada vhost de cliente, inserta antes del último
# </VirtualHost> un bloque marcado con `Define FA_SPA_UPSTREAM <ERP>` + `Include`. Es idempotente (sustituye el bloque).
# Guarda copia de cada fichero que toca y, si `apache2ctl configtest` falla, las restaura y no recarga Apache.
# Los hosts de partner (*.findair.net) solo existen en producción: en sandbox no hay nada que probar de ellos.
#
# Requisitos del BFF (su .env, aparte): PUBLIC_ORIGINS=<orígenes https de esos dominios> y
# TRUSTED_PROXIES=<IP de este servidor>, para que el BFF vea la IP real del visitante.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Ejecutalo con sudo."; exit 1; }

MODO="${1:-}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
SNIPPET_SRC="$AQUI/apache/findair-public-spa.conf"
SNIPPET_DST=/etc/apache2/findair-public-spa.conf
SITES=/etc/apache2/sites-available
STAMP=$(date +%Y%m%d-%H%M%S)
INI="# >>> findair-public-spa"
FIN="# <<< findair-public-spa"
declare -a CAMBIADOS=()

case "$MODO" in
  sandbox|quitar-sandbox)
    UPSTREAM=https://sandbox.erp.findair.it
    VHOSTS=(sandbox.findair.it.conf) ;;
  produccion|quitar-produccion)
    UPSTREAM=https://erp.findair.it
    VHOSTS=(findair.it.conf findair.conf)
    # Partners: un vhost por subdominio *.findair.net (se excluyen los que no son una aplicación de cliente).
    for f in "$SITES"/*.findair.net.conf; do
      b=$(basename "$f")
      case "$b" in doc.findair.net.conf) continue ;; esac
      VHOSTS+=("$b")
    done ;;
  *) echo "Uso: sudo bash $0 sandbox|produccion|quitar-sandbox|quitar-produccion"; exit 1 ;;
esac

limpiar() { # fichero: quita un bloque anterior
  sed -i "/^[[:space:]]*$INI\$/,/^[[:space:]]*$FIN\$/d" "$1"   # marcadores sin metacaracteres de regex ni '/' 
}

for v in "${VHOSTS[@]}"; do
  f="$SITES/$v"
  [ -f "$f" ] || { echo "  (no existe $v, se omite)"; continue; }
  cp -a "$f" "$f.bak-$STAMP"
  CAMBIADOS+=("$f")
  limpiar "$f"
  case "$MODO" in
    quitar-*) echo "  $v: bloque retirado (copia: $f.bak-$STAMP)"; continue ;;
  esac
  # El bloque va en el último <VirtualHost>, que debe ser el *:443.
  ultimo=$(grep -n '<VirtualHost' "$f" | tail -1)
  case "$ultimo" in *":443>"*) ;; *) echo "ERROR: el último VirtualHost de $v no es *:443; no se toca."; for c in "${CAMBIADOS[@]}"; do cp -a "$c.bak-$STAMP" "$c"; done; exit 1 ;; esac
  linea=$(grep -n '</VirtualHost>' "$f" | tail -1 | cut -d: -f1)
  sed -i "${linea}i\\    $INI\\n    Define FA_SPA_UPSTREAM $UPSTREAM\\n    Include $SNIPPET_DST\\n    $FIN" "$f"
  echo "  $v: bloque aplicado -> $UPSTREAM (copia: $f.bak-$STAMP)"
done

case "$MODO" in
  quitar-*) ;;
  *) cp "$SNIPPET_SRC" "$SNIPPET_DST"; echo "  snippet -> $SNIPPET_DST" ;;
esac

if apache2ctl configtest; then
  systemctl reload apache2
  echo "OK: Apache recargado."
else
  echo "ERROR en la configuracion: restaurando copias y sin recargar."
  for f in "${CAMBIADOS[@]}"; do cp -a "$f.bak-$STAMP" "$f"; done
  exit 1
fi
