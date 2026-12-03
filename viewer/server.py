"""Serve the local viewer and save works into their project folders."""

import argparse
import json
import os
import re
import signal
import socket
import subprocess
import webbrowser
from contextlib import suppress
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ID = r"[a-z0-9]+(?:-[a-z0-9]+)*"
WORKS_ROUTE = re.compile(rf"/api/projects/({ID})/works(?:/({ID}))?")
VITE_PACKAGE = "vite@8.4.1"


def works_folder(project):
    project_path = ROOT / "projects" / project
    works = project_path / "works"
    if project_path.resolve() != project_path or works.resolve() != works:
        return None
    if (project_path / "samples" / "index.json").is_file():
        return works
    return None


def write_work(path, work, create_only):
    encoded = json.dumps(work, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    path.parent.mkdir(exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as pending:
        temp = Path(pending.name)
        try:
            pending.write(encoded)
            pending.close()
            if create_only:
                os.link(temp, path)
            else:
                os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


class ViewerHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        match = WORKS_ROUTE.fullmatch(urlsplit(self.path).path)
        if not match:
            super().do_GET()
            return
        project, work_id = match.groups()
        folder = works_folder(project)
        if folder is None or work_id is not None:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        try:
            ids = sorted(entry.name for entry in folder.glob("*")
                         if re.fullmatch(ID, entry.name) and not entry.is_symlink()
                         and (entry / "work.json").is_file())
        except OSError:
            self.send_error(HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        body = json.dumps(ids).encode("utf-8")
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_PUT(self):
        match = WORKS_ROUTE.fullmatch(urlsplit(self.path).path)
        if not match or not match[2]:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        # Allow writes only from the viewer served on this local origin.
        port = getattr(self.server, "viewer_port", self.server.server_port)
        host = self.headers.get("Host")
        local_hosts = {"127.0.0.1", "localhost"}
        allowed_hosts = local_hosts if port == 80 else {f"{name}:{port}" for name in local_hosts}
        if host not in allowed_hosts or self.headers.get("Origin") != f"http://{host}":
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        folder = works_folder(match[1])
        if folder is None:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        if self.headers.get_content_type() != "application/json":
            self.send_error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0:
                raise ValueError("Empty artwork")
            work = json.loads(self.rfile.read(length))
            if (not isinstance(work, dict) or work.get("version") != 1
                    or not isinstance(work.get("name"), str) or not work["name"].strip()
                    or not isinstance(work.get("algorithm"), dict)
                    or not isinstance(work.get("palette"), list) or not isinstance(work.get("pieces"), list)):
                raise ValueError("Invalid artwork")
            path = folder / match[2] / "work.json"
            if path.parent.is_symlink() or path.is_symlink():
                self.send_error(HTTPStatus.FORBIDDEN)
                return
            folder.mkdir(exist_ok=True)
            write_work(path, work, create_only=self.headers.get("If-None-Match") == "*")
        except (ValueError, RecursionError):
            self.send_error(HTTPStatus.BAD_REQUEST)
            return
        except FileExistsError:
            self.send_error(HTTPStatus.PRECONDITION_FAILED)
            return
        except OSError:
            self.send_error(HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()


def run_vite(port, open_browser):
    if port == 0:
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]

    def stop(_signum, _frame):
        raise SystemExit(143)

    signal.signal(signal.SIGTERM, stop)
    with TemporaryDirectory(prefix="art-viewer-vite-") as cache:
        with ThreadingHTTPServer(("127.0.0.1", 0), ViewerHandler) as server:
            server.viewer_port = port
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            env = dict(os.environ, ART_VIEWER_API=f"http://127.0.0.1:{server.server_port}", ART_VIEWER_VITE_CACHE=cache)
            command = ["npm", "exec", "--yes", "--package", VITE_PACKAGE, "--", "vite",
                       "--configLoader", "native", "--port", str(port)]
            if open_browser:
                command += ["--open", "/viewer/"]
            try:
                vite = subprocess.Popen(command, cwd=ROOT, env=env, start_new_session=True)
                try:
                    return vite.wait()
                except KeyboardInterrupt:
                    return 130
                finally:
                    # npm launches Vite as a descendant, so signal the whole group.
                    with suppress(ProcessLookupError):
                        os.killpg(vite.pid, signal.SIGTERM)
                    try:
                        vite.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        with suppress(ProcessLookupError):
                            os.killpg(vite.pid, signal.SIGKILL)
                        vite.wait()
            except FileNotFoundError:
                print("Vite の起動には Node.js と npm が必要です。", flush=True)
                return 1
            finally:
                server.shutdown()
                worker.join()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-open", action="store_true")
    parser.add_argument("--vite", action="store_true")
    args = parser.parse_args()
    if args.vite:
        return run_vite(args.port, open_browser=not args.no_open)
    with ThreadingHTTPServer(("127.0.0.1", args.port), ViewerHandler) as server:
        url = f"http://127.0.0.1:{server.server_port}/viewer/"
        print(url, flush=True)
        if not args.no_open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    raise SystemExit(main())
