#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Buscar un puerto libre automáticamente a partir de 8090 (o usar el primer argumento numérico)
if [[ "${1:-}" =~ ^[0-9]+$ ]]; then
  PORT="$1"
else
  PORT="$(python3 -c '
import socket
for p in range(8090, 8150):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", p)) != 0:
            print(p)
            break
')"
fi

URL="http://127.0.0.1:${PORT}"

echo "============================================================"
echo "  🎹 AURA SYNTH-88 · Piano & Sintetizador Workstation"
echo "  Servidor local activo en: ${URL}"
echo "  Presiona Ctrl+C para detener el servidor."
echo "============================================================"

launch_ui() {
  sleep 0.6
  if [[ "${1:-}" == "--browser" ]]; then
    xdg-open "$URL" >/dev/null 2>&1 || true
    return
  fi

  # Lanzar en modo ventana dedicada sin barras de direcciones si hay navegador Chromium/Brave
  for bin in brave chromium google-chrome-stable google-chrome; do
    if command -v "$bin" >/dev/null 2>&1; then
      "$bin" --app="$URL" >/dev/null 2>&1 &
      return
    fi
  done

  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
  fi
}

launch_ui "${1:-}" &

cd "$DIR"
exec python3 -m http.server "$PORT" --bind 127.0.0.1
