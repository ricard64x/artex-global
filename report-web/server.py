"""Serve only the static report-review interface. No uploads or scanner APIs."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ROUTES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/local-report-summary.js": ("local-report-summary.js", "text/javascript; charset=utf-8"),
}

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.serve(False)

    def do_HEAD(self):
        self.serve(True)

    def serve(self, head_only):
        if self.path == "/healthz":
            body, mime, status = b"ok\n", "text/plain", 200
        elif self.path in ROUTES:
            name, mime = ROUTES[self.path]
            body, status = (ROOT / name).read_bytes(), 200
        else:
            body, mime, status = b"Not found\n", "text/plain", 404
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def do_POST(self):
        self.send_error(405)

if __name__ == "__main__":
    HTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
