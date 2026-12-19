#!/bin/sh
set -eu
until splinefy-sync; do
  echo "splinefy: δεν τράβηξε από το GitHub, ξαναδοκιμάζω σε 15 s"
  [ -e "${SPLINEFY_DIR:-/srv/splinefy}/current" ] && break     # υπάρχει παλιά έκδοση: σέρβιρε αυτή
  sleep 15
done
( while sleep "$INTERVAL"; do splinefy-sync || echo "splinefy: αποτυχία ενημέρωσης, κρατάω την τρέχουσα"; done ) &
exec nginx -g 'daemon off;'
