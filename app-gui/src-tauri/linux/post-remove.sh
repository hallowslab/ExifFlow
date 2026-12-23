#!/bin/sh
# Remove ExifFlow per-user application data on package removal.
# User media under Pictures/ExifFlow is intentionally NOT touched.

set -e

# Debian postrm: remove|purge -> clean; upgrade/abort/failed-upgrade -> keep.
# RPM postun: 0 -> uninstall; 1+ -> upgrade -> keep.
case "${1:-}" in
  upgrade|failed-upgrade|abort-install|abort-upgrade|disappear)
    exit 0
    ;;
esac
if [ -n "${1:-}" ] && [ "${1:-}" != "0" ] && [ "${1:-}" != "remove" ] && [ "${1:-}" != "purge" ]; then
  exit 0
fi

if [ -r /etc/passwd ]; then
  while IFS=: read -r _ _ _ _ _ home _; do
    [ -n "$home" ] || continue
    case "$home" in
      /home/*|/root) ;;
      *) continue ;;
    esac
    [ -d "$home" ] || continue
    rm -rf \
      "$home/.local/share/com.exifflow.htl" \
      "$home/.local/share/ExifFlow" \
      "$home/.cache/com.exifflow.htl" \
      "$home/.config/com.exifflow.htl" 2>/dev/null || true
  done < /etc/passwd
fi

exit 0
