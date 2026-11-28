"""Smoke-test a deployment: python -m scripts.smoke --api https://x.onrender.com --web https://y.vercel.app"""

from __future__ import annotations

import argparse
import sys
import time

import httpx


def check(name: str, ok: bool, detail: str = "") -> bool:
    print(f"{'PASS' if ok else 'FAIL'}  {name}{f'  ({detail})' if detail else ''}")
    return ok


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", required=True)
    ap.add_argument("--web", required=True)
    a = ap.parse_args()
    api, web = a.api.rstrip("/"), a.web.rstrip("/")
    results: list[bool] = []
    with httpx.Client(timeout=90, follow_redirects=True) as c:
        t = time.perf_counter()
        r = c.get(f"{api}/health")  # first call may wake a sleeping free instance
        results.append(check("api /health", r.status_code == 200 and r.json().get("status") == "ok",
                             f"{time.perf_counter() - t:.1f}s"))
        r = c.get(f"{api}/demo")
        results.append(check("api /demo", r.status_code == 200 and "metrics" in r.text))
        r = c.options(f"{api}/runs", headers={"Origin": web,
                                              "Access-Control-Request-Method": "POST"})
        results.append(check("CORS allows the frontend",
                             r.headers.get("access-control-allow-origin") == web))
        r = c.post(f"{api}/connection/test", json={"url": "http://169.254.169.254/latest"})
        results.append(check("SSRF guard blocks metadata IP",
                             r.status_code == 200 and r.json().get("ok") is False))
        for path in ("/", "/demo", "/new", "/history"):
            r = c.get(f"{web}{path}")
            results.append(check(f"web {path}", r.status_code == 200 and 'id="root"' in r.text))
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
