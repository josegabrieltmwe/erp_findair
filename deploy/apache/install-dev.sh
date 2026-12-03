#!/usr/bin/env bash
# Instala el vhost local con HMR erp-findair-dev.php8 (ejecutar con: sudo bash deploy/apache/install-dev.sh).
# Los certificados NO están en el repo: se generan con mkcert como el usuario de desarrollo
# (mkcert -cert-file erp-findair-dev.php8.pem -key-file erp-findair-dev.php8-key.pem \
#    erp-findair-dev.php8 www.erp-findair-dev.php8) y se pasan en CERT_DIR (por defecto, el
# directorio actual). Si ya están instalados en /etc/apache2/ssl, solo se actualiza el vhost.
# Después: cd web/apps/operations && VITE_DEV_PUBLIC_HOST=erp-findair-dev.php8 pnpm dev
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$D/../.." && pwd)"
CERT_DIR="${CERT_DIR:-$PWD}"
SSL=/etc/apache2/ssl
NAME=erp-findair-dev.php8
if [[ -f "$CERT_DIR/$NAME.pem" && -f "$CERT_DIR/$NAME-key.pem" ]]; then
  install -m 644 -o root -g root "$CERT_DIR/$NAME.pem"     "$SSL/$NAME.pem"
  install -m 600 -o root -g root "$CERT_DIR/$NAME-key.pem" "$SSL/$NAME-key.pem"
elif [[ ! -f "$SSL/$NAME.pem" || ! -f "$SSL/$NAME-key.pem" ]]; then
  echo "Faltan los certificados: genéralos con mkcert y pasa CERT_DIR=<carpeta> (ver cabecera)." >&2
  exit 1
fi
sed "s|@ROOT@|$ROOT|g" "$D/$NAME.conf" > "/etc/apache2/sites-available/$NAME.conf"
chmod 644 "/etc/apache2/sites-available/$NAME.conf"
grep -q "$NAME" /etc/hosts || echo "127.0.0.1 $NAME www.$NAME" >> /etc/hosts
a2enmod -q proxy proxy_http
a2ensite "$NAME.conf"
apache2ctl configtest
systemctl reload apache2
echo "OK -> https://$NAME/ (arranca Vite: VITE_DEV_PUBLIC_HOST=$NAME pnpm dev)"
