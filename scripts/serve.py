"""Local preview server: python scripts/serve.py [port]

Same as `python -m http.server`, plus HTTP Range support. Without ranges the
browser cannot seek in a preview that has not fully downloaded, so scrubbing
the waveform would snap back to the start. Real static hosts already do this.
"""
from __future__ import annotations

import os
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class RangeHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        path = self.translate_path(self.path)
        if not match or not any(match.groups()) or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        first, last = match.groups()
        if first:
            start, end = int(first), min(int(last) if last else size - 1, size - 1)
        else:  # "bytes=-N": the final N bytes
            start, end = max(0, size - int(last)), size - 1
        if start > end:
            self.send_error(416, "Requested range not satisfiable")
            return None
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        file = open(path, "rb")
        file.seek(start)
        self.remaining = end - start + 1
        return file

    def copyfile(self, source, output):
        remaining = getattr(self, "remaining", None)
        if remaining is None:
            return super().copyfile(source, output)
        self.remaining = None
        while remaining > 0:
            chunk = source.read(min(64 * 1024, remaining))
            if not chunk:
                break
            output.write(chunk)
            remaining -= len(chunk)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4800
    print(f"BEATKILLERZ on http://localhost:{port}  (Ctrl+C to stop)")
    ThreadingHTTPServer(("", port), partial(RangeHandler, directory=str(ROOT))).serve_forever()
