#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec python3 -u - "${PORT:-8000}" <<'PY'
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

port = int(sys.argv[1])
with ThreadingHTTPServer(("127.0.0.1", port), SimpleHTTPRequestHandler) as server:
    url = f"http://127.0.0.1:{server.server_port}/viewer/"
    print(url, flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
