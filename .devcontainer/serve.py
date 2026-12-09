"""Serves the site on port 8080 for a codespace.

Same as `python3 -m http.server 8080`, except that it tells browsers to check for a newer
copy of each file on every load. Without that, a browser can keep showing an old game list
for hours after the codespace pulls new games from GitHub. Unchanged files still load from
the browser's cache (the server answers "304 Not Modified"), so reloads stay fast.
"""
import functools
import http.server
import os

PORT = 8080
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    # A game page asks for many files at once; the default queue of 5 can turn some away.
    request_queue_size = 64


if __name__ == "__main__":
    print("Serving the site on port %d (Ctrl+C to stop)" % PORT, flush=True)
    Server(("", PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
