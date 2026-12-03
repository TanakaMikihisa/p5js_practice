#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec python3 -u viewer/server.py --vite --port "${PORT:-8000}" "$@"
