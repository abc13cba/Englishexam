"""Opaque-box E2E test harness for Englishexam (read:on).

Provides:
- Managed & external WranglerServer lifecycle with two-level readiness probes
- Stdlib HTTP + CookieJar ApiClient / ApiResponse
- NodeRunner for `node --experimental-strip-types` and CLI checks
- Playwright Sync API BrowserManager
- Opaque-box UI navigation, auth, modal, Cobalt theme, layout, and CLS helpers
"""

from __future__ import annotations

import atexit
import http.cookiejar
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, IO

from playwright.sync_api import Browser, BrowserContext, Locator, Page, Playwright, sync_playwright

from tests.e2e import REPO_ROOT

# ---------------------------------------------------------------------------
# Viewport presets (width x height in CSS px)
# ---------------------------------------------------------------------------

VIEWPORT_MOBILE_360: dict[str, int] = {"width": 360, "height": 740}
VIEWPORT_MOBILE_390: dict[str, int] = {"width": 390, "height": 844}
VIEWPORT_DESKTOP_1280: dict[str, int] = {"width": 1280, "height": 800}

# ---------------------------------------------------------------------------
# Exceptions & Port helpers
# ---------------------------------------------------------------------------


class HarnessPreflightError(RuntimeError):
    """Raised when E2E harness preflight checks or server startup fail (exit code 2)."""


def free_port(host: str = "127.0.0.1") -> int:
    """Allocate an available ephemeral localhost TCP port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind((host, 0))
        return int(sock.getsockname()[1])


def free_port_pair(host: str = "127.0.0.1") -> tuple[int, int]:
    """Allocate two distinct ephemeral localhost TCP ports (http_port, inspector_port)."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s1:
        s1.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s1.bind((host, 0))
        p1 = int(s1.getsockname()[1])
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s2:
            s2.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s2.bind((host, 0))
            p2 = int(s2.getsockname()[1])
    if p1 == p2:
        # Defensive fallback (holding s1 open while binding s2 prevents collisions)
        p2 = free_port(host)
    return p1, p2


# ---------------------------------------------------------------------------
# Active server registry & guaranteed signal/atexit teardown
# ---------------------------------------------------------------------------

_ACTIVE_SERVERS_LOCK = threading.Lock()
_ACTIVE_SERVERS: set["WranglerServer"] = set()
_CLEANUP_HOOKS_INSTALLED = False
_PREV_SIGINT: Any = None
_PREV_SIGTERM: Any = None


def _cleanup_all_servers() -> None:
    with _ACTIVE_SERVERS_LOCK:
        servers = list(_ACTIVE_SERVERS)
    for srv in servers:
        try:
            srv.stop()
        except Exception:
            pass


def _signal_handler(signum: int, frame: Any) -> None:
    _cleanup_all_servers()
    prev = _PREV_SIGINT if signum == signal.SIGINT else _PREV_SIGTERM
    if callable(prev):
        prev(signum, frame)
    elif signum == signal.SIGINT:
        raise KeyboardInterrupt
    else:
        sys.exit(128 + signum)


def _ensure_cleanup_hooks() -> None:
    global _CLEANUP_HOOKS_INSTALLED, _PREV_SIGINT, _PREV_SIGTERM
    with _ACTIVE_SERVERS_LOCK:
        if _CLEANUP_HOOKS_INSTALLED:
            return
        atexit.register(_cleanup_all_servers)
        if threading.current_thread() is threading.main_thread():
            _PREV_SIGINT = signal.getsignal(signal.SIGINT)
            _PREV_SIGTERM = signal.getsignal(signal.SIGTERM)
            signal.signal(signal.SIGINT, _signal_handler)
            signal.signal(signal.SIGTERM, _signal_handler)
        _CLEANUP_HOOKS_INSTALLED = True


# ---------------------------------------------------------------------------
# Stdlib HTTP / Cookie Client
# ---------------------------------------------------------------------------


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Prevent automatic redirect following so 3xx status & headers are captured verbatim."""

    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> None:
        return None


@dataclass
class ApiResponse:
    status: int
    headers: dict[str, str]
    set_cookies: list[str]
    text: str
    json_data: Any
    content_type: str
    url: str

    @property
    def ok(self) -> bool:
        return 200 <= self.status < 300

    def header(self, name: str, default: str = "") -> str:
        return self.headers.get(name.lower(), default)


class ApiClient:
    """Dedicated HTTP client backed by stdlib urllib.request + isolated CookieJar."""

    def __init__(self, base_url: str, default_timeout: float = 15.0) -> None:
        self.base_url: str = base_url.rstrip("/")
        self.default_timeout: float = default_timeout
        self.cookie_jar: http.cookiejar.CookieJar = http.cookiejar.CookieJar()
        self._raw_cookie_header: str | None = None
        self._opener = urllib.request.build_opener(
            _NoRedirectHandler(),
            urllib.request.HTTPCookieProcessor(self.cookie_jar),
        )

    def _resolve_url(self, path: str) -> str:
        if path.startswith("http://") or path.startswith("https://"):
            return path
        if not path.startswith("/"):
            path = "/" + path
        return f"{self.base_url}{path}"

    def get_cookie(self, name: str) -> str | None:
        for cookie in self.cookie_jar:
            if cookie.name == name:
                return cookie.value
        return None

    def clear_cookies(self) -> None:
        self.cookie_jar.clear()
        self._raw_cookie_header = None

    def set_raw_cookie(self, header_value: str | None) -> None:
        """Set a raw `Cookie` header string (e.g. for forged-token negative tests)."""
        self._raw_cookie_header = header_value

    def request(
        self,
        method: str,
        path: str,
        json_body: Any = None,
        raw_body: bytes | str | None = None,
        headers: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> ApiResponse:
        url = self._resolve_url(path)
        req_headers: dict[str, str] = {"Accept": "application/json, text/html, */*"}
        if headers:
            req_headers.update(headers)

        has_ct = any(k.lower() == "content-type" for k in req_headers)
        data: bytes | None = None
        if json_body is not None:
            data = json.dumps(json_body, ensure_ascii=False).encode("utf-8")
            if not has_ct:
                req_headers["Content-Type"] = "application/json; charset=utf-8"
        elif raw_body is not None:
            data = raw_body.encode("utf-8") if isinstance(raw_body, str) else raw_body
        elif method.upper() in {"POST", "PUT", "PATCH"}:
            data = b""

        if self._raw_cookie_header is not None and not any(k.lower() == "cookie" for k in req_headers):
            req_headers["Cookie"] = self._raw_cookie_header

        req = urllib.request.Request(url=url, data=data, headers=req_headers, method=method.upper())
        effective_timeout = self.default_timeout if timeout is None else timeout

        raw_msg: Any
        resp_url: str
        try:
            with self._opener.open(req, timeout=effective_timeout) as resp:
                status = int(resp.status)
                raw_msg = resp.headers
                body_bytes = resp.read()
                resp_url = resp.geturl()
        except urllib.error.HTTPError as err:
            status = int(err.code)
            raw_msg = err.headers
            body_bytes = err.read() if err.fp is not None else b""
            resp_url = err.geturl() or url
            # Extract Set-Cookie headers on error responses too (e.g., logout/redirect)
            if raw_msg is not None and err.fp is not None:
                try:
                    self.cookie_jar.extract_cookies(err, req)
                except Exception:
                    pass

        text = body_bytes.decode("utf-8", errors="replace")
        headers_dict: dict[str, str] = {}
        set_cookies: list[str] = []
        if raw_msg is not None:
            for k, v in raw_msg.items():
                headers_dict[k.lower()] = v
            if hasattr(raw_msg, "get_all"):
                set_cookies = list(raw_msg.get_all("Set-Cookie") or [])
            elif "set-cookie" in headers_dict:
                set_cookies = [headers_dict["set-cookie"]]

        content_type = headers_dict.get("content-type", "")
        json_data: Any = None
        if text.strip():
            try:
                json_data = json.loads(text)
            except (ValueError, TypeError):
                json_data = None

        return ApiResponse(
            status=status,
            headers=headers_dict,
            set_cookies=set_cookies,
            text=text,
            json_data=json_data,
            content_type=content_type,
            url=resp_url,
        )

    def get(self, path: str, headers: dict[str, str] | None = None, timeout: float | None = None) -> ApiResponse:
        return self.request("GET", path, headers=headers, timeout=timeout)

    def post(
        self,
        path: str,
        json_body: Any = None,
        raw_body: bytes | str | None = None,
        headers: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> ApiResponse:
        return self.request("POST", path, json_body=json_body, raw_body=raw_body, headers=headers, timeout=timeout)

    def put(
        self,
        path: str,
        json_body: Any = None,
        raw_body: bytes | str | None = None,
        headers: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> ApiResponse:
        return self.request("PUT", path, json_body=json_body, raw_body=raw_body, headers=headers, timeout=timeout)

    def patch(
        self,
        path: str,
        json_body: Any = None,
        raw_body: bytes | str | None = None,
        headers: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> ApiResponse:
        return self.request("PATCH", path, json_body=json_body, raw_body=raw_body, headers=headers, timeout=timeout)

    def delete(
        self,
        path: str,
        json_body: Any = None,
        raw_body: bytes | str | None = None,
        headers: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> ApiResponse:
        return self.request("DELETE", path, json_body=json_body, raw_body=raw_body, headers=headers, timeout=timeout)


# ---------------------------------------------------------------------------
# WranglerServer lifecycle manager
# ---------------------------------------------------------------------------


def ensure_dist_built(repo_root: Path | str = REPO_ROOT, build_mode: str = "auto") -> None:
    """Preflight check for dist/index.html supporting build_mode: always | auto | never."""
    root = Path(repo_root)
    dist_index = root / "dist" / "index.html"
    if build_mode not in {"always", "auto", "never"}:
        raise HarnessPreflightError(f"Invalid build_mode: {build_mode!r}")

    if build_mode == "never":
        if not dist_index.is_file():
            raise HarnessPreflightError(
                f"Preflight failed: {dist_index} does not exist and --no-build was specified. "
                "Run 'npm run build' or omit --no-build."
            )
        return

    should_build = build_mode == "always" or not dist_index.is_file()
    if not should_build:
        return

    proc = subprocess.run(
        ["npm", "run", "build"],
        cwd=str(root),
        capture_output=True,
        text=True,
        timeout=180,
    )
    if proc.returncode != 0 or not dist_index.is_file():
        tail_out = (proc.stdout or "")[-1500:]
        tail_err = (proc.stderr or "")[-1500:]
        raise HarnessPreflightError(
            f"'npm run build' failed (rc={proc.returncode}).\n"
            f"--- stdout ---\n{tail_out}\n--- stderr ---\n{tail_err}"
        )


class WranglerServer:
    """Manages local `wrangler dev` with isolated D1 persistence or wraps an external base_url."""

    def __init__(
        self,
        repo_root: Path | str = REPO_ROOT,
        base_url: str | None = None,
        build_mode: str = "auto",
        startup_timeout: float = 30.0,
        persist_prefix: str = "readon_e2e_",
        config_path: Path | str | None = None,
    ) -> None:
        self.repo_root: Path = Path(repo_root).resolve()
        self.is_local_managed: bool = base_url is None
        self.base_url: str = base_url.rstrip("/") if base_url else ""
        self.build_mode: str = build_mode
        self.startup_timeout: float = startup_timeout
        self._persist_prefix: str = persist_prefix
        self._config_path: Path | None = Path(config_path) if config_path else None

        self.port: int | None = None
        self.inspector_port: int | None = None
        self.persist_dir: Path | None = None
        self.log_path: Path | None = None

        self.spa_ready: bool = False
        self.api_ready: bool = False
        self.has_admin: bool | None = None
        self.api_unavailable_reason: str | None = None

        self._proc: subprocess.Popen[str] | None = None
        self._log_file: IO[str] | None = None
        self._started: bool = False

    @classmethod
    def ephemeral(
        cls,
        repo_root: Path | str = REPO_ROOT,
        startup_timeout: float = 30.0,
        build_mode: str = "auto",
        config_path: Path | str | None = None,
    ) -> "WranglerServer":
        """Create a fresh isolated WranglerServer (use as `with WranglerServer.ephemeral() as srv:`)."""
        return cls(
            repo_root=repo_root,
            base_url=None,
            build_mode=build_mode,
            startup_timeout=startup_timeout,
            persist_prefix="readon_e2e_ephem_",
            config_path=config_path,
        )

    def __enter__(self) -> "WranglerServer":
        return self.start()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()

    def start(self) -> "WranglerServer":
        if self._started:
            return self

        if not self.is_local_managed:
            self._wait_for_ready()
            self._started = True
            return self

        wrangler_bin = self.repo_root / "node_modules" / ".bin" / "wrangler"
        if not wrangler_bin.is_file():
            raise HarnessPreflightError(
                f"Local wrangler binary not found at {wrangler_bin}. Ensure node_modules are installed."
            )

        ensure_dist_built(self.repo_root, build_mode=self.build_mode)

        self.port, self.inspector_port = free_port_pair()
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.persist_dir = Path(tempfile.mkdtemp(prefix=self._persist_prefix))
        self.log_path = self.persist_dir / "wrangler.log"

        _ensure_cleanup_hooks()
        try:
            self._log_file = open(self.log_path, "w", encoding="utf-8", buffering=1)
            cmd = [
                str(wrangler_bin),
                "dev",
                "--local",
                "--ip",
                "127.0.0.1",
                "--port",
                str(self.port),
                "--inspector-port",
                str(self.inspector_port),
                "--persist-to",
                str(self.persist_dir),
                "--show-interactive-dev-session=false",
            ]
            if self._config_path is not None:
                cmd.extend(["--config", str(self._config_path)])

            env = os.environ.copy()
            env["CI"] = "true"
            env["WRANGLER_SEND_METRICS"] = "false"

            self._proc = subprocess.Popen(
                cmd,
                cwd=str(self.repo_root),
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=self._log_file,
                stderr=subprocess.STDOUT,
                text=True,
                start_new_session=True,
            )
            with _ACTIVE_SERVERS_LOCK:
                _ACTIVE_SERVERS.add(self)

            self._wait_for_ready()
            self._started = True
            return self
        except Exception as exc:
            logs = self.tail_logs(40)
            self.stop()
            if isinstance(exc, HarnessPreflightError):
                raise
            raise HarnessPreflightError(
                f"Failed to start WranglerServer ({self.base_url}): {exc}\n"
                f"--- wrangler.log (tail) ---\n{logs}"
            ) from exc

    def _wait_for_ready(self) -> None:
        deadline = time.monotonic() + self.startup_timeout
        client = ApiClient(self.base_url, default_timeout=2.5)
        last_err: str = "no response yet"

        while time.monotonic() < deadline:
            if self._proc is not None:
                rc = self._proc.poll()
                if rc is not None:
                    logs = self.tail_logs(40)
                    raise HarnessPreflightError(
                        f"wrangler dev exited prematurely with code {rc} before becoming ready.\n"
                        f"--- wrangler.log (tail) ---\n{logs}"
                    )
            try:
                resp = client.get("/", timeout=2.0)
                if (
                    resp.status == 200
                    and "text/html" in resp.content_type.lower()
                    and '<div id="root">' in resp.text
                ):
                    self.spa_ready = True
                    break
                last_err = f"GET / returned HTTP {resp.status} ({resp.content_type})"
            except Exception as exc:
                last_err = str(exc)
            time.sleep(0.1)

        if not self.spa_ready:
            logs = self.tail_logs(40)
            raise HarnessPreflightError(
                f"Timed out after {self.startup_timeout:.1f}s waiting for SPA readiness at {self.base_url}/ "
                f"(last error: {last_err}).\n--- wrangler.log (tail) ---\n{logs}"
            )

        self.refresh_health(retry_seconds=2.5)

    def refresh_health(self, retry_seconds: float = 0.0) -> dict[str, Any]:
        """Level 2 readiness probe: GET /api/health -> 200 application/json {ok:true, db:'ok'}."""
        client = ApiClient(self.base_url, default_timeout=5.0)
        deadline = time.monotonic() + max(0.0, retry_seconds)
        resp: ApiResponse | None = None
        last_exc: Exception | None = None

        while True:
            try:
                resp = client.get("/api/health", timeout=4.0)
                ct = resp.content_type.lower()
                # If we got SPA HTML fallback or valid JSON 200, no need to keep retrying.
                if "text/html" in ct:
                    break
                if resp.status == 200 and ct.startswith("application/json"):
                    break
                if time.monotonic() >= deadline:
                    break
            except Exception as exc:
                last_exc = exc
                if time.monotonic() >= deadline:
                    break
            time.sleep(0.15)

        if resp is None:
            self.api_ready = False
            self.has_admin = None
            self.api_unavailable_reason = f"GET /api/health failed: {last_exc}"
            return {"apiReady": False, "hasAdmin": None, "reason": self.api_unavailable_reason}

        ct = resp.content_type.lower()
        data = resp.json_data
        if (
            resp.status == 200
            and ct.startswith("application/json")
            and isinstance(data, dict)
            and data.get("ok") is True
            and data.get("db") == "ok"
        ):
            self.api_ready = True
            self.has_admin = bool(data.get("hasAdmin"))
            self.api_unavailable_reason = None
            return {"apiReady": True, "hasAdmin": self.has_admin, "payload": data}

        self.api_ready = False
        self.has_admin = None
        if "text/html" in ct:
            self.api_unavailable_reason = (
                "GET /api/health returned text/html (SPA fallback — Worker API not wired or /api/* not routed to Worker)"
            )
        else:
            snippet = resp.text[:300].replace("\n", " ")
            self.api_unavailable_reason = (
                f"GET /api/health returned HTTP {resp.status} ({resp.content_type}): {snippet}"
            )
        return {"apiReady": False, "hasAdmin": None, "reason": self.api_unavailable_reason}

    def tail_logs(self, lines: int = 40) -> str:
        """Return the last N lines of wrangler.log (empty string in external mode)."""
        if self._log_file is not None:
            try:
                self._log_file.flush()
            except Exception:
                pass
        if self.log_path is None or not self.log_path.is_file():
            return ""
        try:
            with open(self.log_path, "r", encoding="utf-8", errors="replace") as f:
                tail = deque(f, maxlen=lines)
            return "".join(tail).strip()
        except Exception as exc:
            return f"<failed to read {self.log_path}: {exc}>"

    def stop(self) -> None:
        """Terminate process group (SIGTERM -> 5s -> SIGKILL) and delete temp persist dir."""
        with _ACTIVE_SERVERS_LOCK:
            _ACTIVE_SERVERS.discard(self)

        proc = self._proc
        self._proc = None
        if proc is not None:
            if proc.poll() is None:
                try:
                    os.killpg(proc.pid, signal.SIGTERM)
                except (ProcessLookupError, PermissionError, OSError):
                    try:
                        proc.terminate()
                    except Exception:
                        pass
                try:
                    proc.wait(timeout=5.0)
                except subprocess.TimeoutExpired:
                    try:
                        os.killpg(proc.pid, signal.SIGKILL)
                    except (ProcessLookupError, PermissionError, OSError):
                        try:
                            proc.kill()
                        except Exception:
                            pass
                    try:
                        proc.wait(timeout=3.0)
                    except Exception:
                        pass

        if self._log_file is not None:
            try:
                self._log_file.close()
            except Exception:
                pass
            self._log_file = None

        if self.persist_dir is not None and self.persist_dir.exists():
            shutil.rmtree(self.persist_dir, ignore_errors=True)

        self._started = False


# ---------------------------------------------------------------------------
# NodeRunner (node --experimental-strip-types & CLI verification)
# ---------------------------------------------------------------------------


@dataclass
class NodeResult:
    returncode: int
    stdout: str
    stderr: str
    json_data: Any = None

    @property
    def json(self) -> Any:
        return self.json_data


def _extract_json_from_stdout(stdout: str, sentinel: str) -> Any:
    if not stdout:
        return None
    lines = stdout.splitlines()
    for line in reversed(lines):
        if line.startswith(sentinel):
            payload = line[len(sentinel) :].strip()
            try:
                return json.loads(payload)
            except (ValueError, TypeError):
                pass
    stripped = stdout.strip()
    if stripped:
        try:
            return json.loads(stripped)
        except (ValueError, TypeError):
            pass
        for line in reversed(lines):
            candidate = line.strip()
            if candidate and candidate[0] in "{[\"":
                try:
                    return json.loads(candidate)
                except (ValueError, TypeError):
                    continue
    return None


class NodeRunner:
    """Runs Node (`--experimental-strip-types`) scripts and repo CLI commands."""

    JSON_SENTINEL: str = "__READON_E2E_JSON__:"

    def __init__(self, repo_root: Path | str = REPO_ROOT) -> None:
        self.repo_root: Path = Path(repo_root).resolve()

    def eval_ts(
        self,
        script: str,
        timeout: float = 30.0,
        env: dict[str, str] | None = None,
    ) -> NodeResult:
        """Execute an inline TypeScript/ESM snippet via `node --experimental-strip-types`."""
        run_env = os.environ.copy()
        run_env.setdefault("NODE_NO_WARNINGS", "1")
        if env:
            run_env.update(env)
        proc = subprocess.run(
            ["node", "--experimental-strip-types", "--input-type=module", "-e", script],
            cwd=str(self.repo_root),
            env=run_env,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return NodeResult(
            returncode=proc.returncode,
            stdout=proc.stdout,
            stderr=proc.stderr,
            json_data=_extract_json_from_stdout(proc.stdout, self.JSON_SENTINEL),
        )

    def run_ts_file(
        self,
        script_path: Path | str,
        args: list[str] | None = None,
        timeout: float = 60.0,
        env: dict[str, str] | None = None,
    ) -> NodeResult:
        """Execute a `.ts`/`.mts` script file via `node --experimental-strip-types`."""
        run_env = os.environ.copy()
        run_env.setdefault("NODE_NO_WARNINGS", "1")
        if env:
            run_env.update(env)
        cmd = ["node", "--experimental-strip-types", str(script_path)]
        if args:
            cmd.extend(args)
        proc = subprocess.run(
            cmd,
            cwd=str(self.repo_root),
            env=run_env,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return NodeResult(
            returncode=proc.returncode,
            stdout=proc.stdout,
            stderr=proc.stderr,
            json_data=_extract_json_from_stdout(proc.stdout, self.JSON_SENTINEL),
        )

    def run_cmd(
        self,
        args: list[str],
        cwd: Path | str | None = None,
        timeout: float = 120.0,
        env: dict[str, str] | None = None,
    ) -> NodeResult:
        """Run an arbitrary CLI command (e.g. `npm run lint`, `npm run build`, `node --test`)."""
        run_env = os.environ.copy()
        if env:
            run_env.update(env)
        proc = subprocess.run(
            args,
            cwd=str(cwd or self.repo_root),
            env=run_env,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return NodeResult(
            returncode=proc.returncode,
            stdout=proc.stdout,
            stderr=proc.stderr,
            json_data=_extract_json_from_stdout(proc.stdout, self.JSON_SENTINEL),
        )


# ---------------------------------------------------------------------------
# Playwright BrowserManager
# ---------------------------------------------------------------------------


class BrowserManager:
    """Manages a lazy headless Chromium Browser and isolated per-test BrowserContexts."""

    def __init__(self, headless: bool = True) -> None:
        self.headless: bool = headless
        self._playwright: Playwright | None = None
        self._browser: Browser | None = None
        self._contexts: set[BrowserContext] = set()

    def __enter__(self) -> "BrowserManager":
        self.start()
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()

    def start(self) -> Browser:
        if self._browser is not None:
            return self._browser
        if not os.environ.get("PLAYWRIGHT_BROWSERS_PATH") and os.path.isdir("/opt/ms-playwright"):
            os.environ["PLAYWRIGHT_BROWSERS_PATH"] = "/opt/ms-playwright"
        self._playwright = sync_playwright().start()
        self._browser = self._playwright.chromium.launch(headless=self.headless)
        return self._browser

    def new_context(
        self,
        viewport: dict[str, int] = VIEWPORT_DESKTOP_1280,
        locale: str = "ko-KR",
        timezone_id: str = "Asia/Seoul",
        **kwargs: Any,
    ) -> BrowserContext:
        browser = self.start()
        ctx = browser.new_context(
            viewport=viewport,
            locale=locale,
            timezone_id=timezone_id,
            **kwargs,
        )
        self._contexts.add(ctx)
        return ctx

    def close_context(self, context: BrowserContext) -> None:
        self._contexts.discard(context)
        try:
            context.close()
        except Exception:
            pass

    def stop(self) -> None:
        for ctx in list(self._contexts):
            try:
                ctx.close()
            except Exception:
                pass
        self._contexts.clear()

        if self._browser is not None:
            try:
                self._browser.close()
            except Exception:
                pass
            self._browser = None

        if self._playwright is not None:
            try:
                self._playwright.stop()
            except Exception:
                pass
            self._playwright = None


# ---------------------------------------------------------------------------
# Page Diagnostics
# ---------------------------------------------------------------------------


@dataclass
class PageDiagnostics:
    pageerrors: list[str] = field(default_factory=list)
    console_errors: list[str] = field(default_factory=list)
    server_5xx: list[str] = field(default_factory=list)
    failed_assets: list[str] = field(default_factory=list)

    def clear(self) -> None:
        self.pageerrors.clear()
        self.console_errors.clear()
        self.server_5xx.clear()
        self.failed_assets.clear()

    def has_issues(
        self,
        allow_console_errors: bool = False,
        allow_server_5xx: bool = False,
        allow_failed_assets: bool = False,
    ) -> bool:
        if self.pageerrors:
            return True
        if not allow_console_errors and self.console_errors:
            return True
        if not allow_server_5xx and self.server_5xx:
            return True
        if not allow_failed_assets and self.failed_assets:
            return True
        return False

    def summary(self) -> str:
        parts: list[str] = []
        if self.pageerrors:
            parts.append(f"pageerrors({len(self.pageerrors)}): {self.pageerrors}")
        if self.console_errors:
            parts.append(f"console_errors({len(self.console_errors)}): {self.console_errors}")
        if self.server_5xx:
            parts.append(f"server_5xx({len(self.server_5xx)}): {self.server_5xx}")
        if self.failed_assets:
            parts.append(f"failed_assets({len(self.failed_assets)}): {self.failed_assets}")
        return "; ".join(parts) if parts else "clean"


def attach_page_diagnostics(page: Page) -> PageDiagnostics:
    """Attach pageerror, console error, 5xx response, and failed same-origin asset listeners."""
    diag = PageDiagnostics()

    def _on_pageerror(err: Any) -> None:
        diag.pageerrors.append(str(err))

    def _on_console(msg: Any) -> None:
        if msg.type != "error":
            return
        text = msg.text or ""
        loc_url = ""
        try:
            loc = msg.location
            if isinstance(loc, dict):
                loc_url = str(loc.get("url") or "")
        except Exception:
            loc_url = ""
        # Expected unauthenticated session check on boot (/api/auth/me -> 401)
        if "/api/auth/me" in loc_url and "401" in text:
            return
        # External CDN font unreachable in offline/restricted sandboxes
        if "cdn.jsdelivr.net" in loc_url and "Failed to load resource" in text:
            return
        diag.console_errors.append(f"{text} ({loc_url})" if loc_url else text)

    def _on_response(resp: Any) -> None:
        try:
            status = int(resp.status)
            url = str(resp.url)
            method = str(resp.request.method)
        except Exception:
            return
        if status >= 500:
            diag.server_5xx.append(f"{status} {method} {url}")
            return
        if status >= 400:
            parsed = urllib.parse.urlparse(url)
            page_parsed = urllib.parse.urlparse(page.url or "")
            same_origin = (
                bool(page_parsed.netloc)
                and parsed.netloc == page_parsed.netloc
            )
            if same_origin and not parsed.path.startswith("/api/"):
                diag.failed_assets.append(f"{status} {method} {url}")

    def _on_requestfailed(req: Any) -> None:
        try:
            url = str(req.url)
            failure = str(req.failure or "")
            method = str(req.method)
        except Exception:
            return
        if "ERR_ABORTED" in failure:
            return
        parsed = urllib.parse.urlparse(url)
        page_parsed = urllib.parse.urlparse(page.url or "")
        same_origin = bool(page_parsed.netloc) and parsed.netloc == page_parsed.netloc
        if same_origin and not parsed.path.startswith("/api/"):
            diag.failed_assets.append(f"FAILED({failure}) {method} {url}")

    page.on("pageerror", _on_pageerror)
    page.on("console", _on_console)
    page.on("response", _on_response)
    page.on("requestfailed", _on_requestfailed)
    return diag


# ---------------------------------------------------------------------------
# Opaque-box UI Navigation, Auth & Modal Helpers
# ---------------------------------------------------------------------------


_RE_TUTORIAL_DIALOG = re.compile(r"튜토리얼|사용법|시작\s*가이드|가이드|read:on", re.I)
_RE_TUTORIAL_CLOSE = re.compile(r"건너뛰기|닫기|나중에|시작하기|완료", re.I)
_RE_GUEST_BTN = re.compile(r"게스트|체험|둘러보기|로그인\s*없이|비회원", re.I)
_RE_REGISTER_TAB = re.compile(r"회원가입|가입하기|새\s*계정|계정\s*만들기", re.I)
_RE_LOGIN_TAB = re.compile(r"^로그인$|로그인\s*하기|기존\s*계정", re.I)
_RE_USERNAME_FIELD = re.compile(r"아이디|사용자명|사용자\s*이름|유저명|계정\s*ID", re.I)
_RE_DISPLAY_NAME_FIELD = re.compile(r"닉네임|표시\s*이름|별명|이름", re.I)
_RE_PASSWORD_FIELD = re.compile(r"비밀번호|암호|PIN", re.I)
_RE_INVITE_FIELD = re.compile(r"초대\s*코드", re.I)
_RE_ACCOUNT_TRIGGER = re.compile(r"계정|내\s*정보|프로필|관리자|로그아웃|게스트", re.I)
_RE_ACCOUNT_DIALOG = re.compile(r"계정|내\s*정보|프로필|관리자", re.I)
_RE_VOCAB_TRIGGER = re.compile(r"단어장|어휘\s*관리|체화\s*어휘|수준\s*테스트|등급\s*관리|등급", re.I)
_RE_VOCAB_DIALOG = re.compile(r"체화\s*어휘\s*관리|단어장", re.I)


def goto_app(page: Page, base_url: str, path: str = "/", timeout_ms: int = 15000) -> None:
    """Navigate to app using domcontentloaded + #root > * visibility (immune to CDN latency)."""
    target = f"{base_url.rstrip('/')}{path if path.startswith('/') else '/' + path}"
    page.goto(target, wait_until="domcontentloaded", timeout=timeout_ms)
    page.locator("#root > *").first.wait_for(state="visible", timeout=timeout_ms)


def _find_visible_tutorial_dialog(page: Page) -> Locator | None:
    dialog = page.get_by_role("dialog", name=_RE_TUTORIAL_DIALOG)
    if dialog.count() > 0 and dialog.first.is_visible():
        return dialog.first
    # Fallback: any visible modal dialog containing tutorial step text (e.g. "1 / 5" or "튜토리얼")
    any_dialogs = page.get_by_role("dialog")
    for idx in range(any_dialogs.count()):
        candidate = any_dialogs.nth(idx)
        try:
            if not candidate.is_visible():
                continue
            txt = candidate.inner_text(timeout=500)
            if re.search(r"튜토리얼|사용법|1\s*/\s*5|시작하기", txt):
                return candidate
        except Exception:
            continue
    return None


def dismiss_tutorial_if_open(page: Page, timeout_ms: int = 1500) -> bool:
    """Dismiss the first-visit tutorial modal if visible (or if it opens within timeout_ms)."""
    deadline = time.monotonic() + (timeout_ms / 1000.0)
    dlg: Locator | None = None
    while time.monotonic() < deadline:
        dlg = _find_visible_tutorial_dialog(page)
        if dlg is not None:
            break
        page.wait_for_timeout(120)

    if dlg is None:
        return False

    close_btn = dlg.get_by_role("button", name=_RE_TUTORIAL_CLOSE)
    if close_btn.count() > 0 and close_btn.first.is_visible():
        close_btn.first.click()
    else:
        page.keyboard.press("Escape")

    try:
        dlg.wait_for(state="hidden", timeout=3000)
    except Exception:
        page.keyboard.press("Escape")
        dlg.wait_for(state="hidden", timeout=2000)
    return True


def _main_nav_locator(page: Page) -> Locator:
    return page.get_by_role("navigation", name="주요 메뉴")


def enter_app_as_guest(
    page: Page,
    base_url: str,
    dismiss_tutorial: bool = True,
    timeout_ms: int = 15000,
) -> None:
    """Open app, click Guest entry if AuthScreen is shown, and optionally dismiss tutorial."""
    goto_app(page, base_url, "/", timeout_ms=timeout_ms)
    nav = _main_nav_locator(page)
    guest_btn = page.get_by_role("button", name=_RE_GUEST_BTN)

    deadline = time.monotonic() + (timeout_ms / 1000.0)
    entered = False
    while time.monotonic() < deadline:
        if nav.count() > 0 and nav.first.is_visible():
            entered = True
            break
        if guest_btn.count() > 0 and guest_btn.first.is_visible():
            guest_btn.first.click()
            nav.first.wait_for(state="visible", timeout=timeout_ms)
            entered = True
            break
        page.wait_for_timeout(120)

    if not entered:
        raise AssertionError(
            "Timed out waiting for main navigation ('주요 메뉴') or Guest entry button on AuthScreen."
        )

    if dismiss_tutorial:
        dismiss_tutorial_if_open(page)


def _locate_form_input(page: Page, pattern: re.Pattern[str], input_type: str | None = None) -> Locator | None:
    by_label = page.get_by_label(pattern)
    if by_label.count() > 0 and by_label.first.is_visible():
        return by_label.first
    by_placeholder = page.get_by_placeholder(pattern)
    if by_placeholder.count() > 0 and by_placeholder.first.is_visible():
        return by_placeholder.first
    if input_type:
        by_type = page.locator(f'input[type="{input_type}"]')
        if by_type.count() > 0 and by_type.first.is_visible():
            return by_type.first
    return None


def _ensure_auth_screen_visible(page: Page, base_url: str, timeout_ms: int) -> None:
    goto_app(page, base_url, "/", timeout_ms=timeout_ms)
    # Wait briefly for auth resolution (either AuthScreen form or main shell)
    deadline = time.monotonic() + min(timeout_ms / 1000.0, 8.0)
    while time.monotonic() < deadline:
        if page.locator('input[type="password"]').count() > 0 and page.locator('input[type="password"]').first.is_visible():
            return
        if _main_nav_locator(page).count() > 0 and _main_nav_locator(page).first.is_visible():
            # If user is currently in guest/shell mode, check if header has a Login/Account button
            login_btn = page.locator("header").get_by_role("button", name=re.compile(r"로그인|계정|게스트", re.I))
            if login_btn.count() > 0 and login_btn.first.is_visible():
                login_btn.first.click()
                page.wait_for_timeout(250)
                if page.locator('input[type="password"]').count() > 0:
                    return
            break
        page.wait_for_timeout(100)

    if page.locator('input[type="password"]').count() == 0:
        raise AssertionError(
            "AuthScreen login/register form not found (no visible password input). "
            "Auth UI (F-08) must render AuthScreen for unauthenticated users."
        )


def register_user_ui(
    page: Page,
    base_url: str,
    username: str,
    password: str,
    display_name: str | None = None,
    invite_code: str | None = None,
    dismiss_tutorial: bool = True,
    timeout_ms: int = 15000,
) -> None:
    """Register a user via the real AuthScreen UI form."""
    _ensure_auth_screen_visible(page, base_url, timeout_ms=timeout_ms)

    # Switch to register tab/mode if available
    reg_tab = page.get_by_role("tab", name=_RE_REGISTER_TAB).or_(
        page.get_by_role("button", name=_RE_REGISTER_TAB)
    )
    if reg_tab.count() > 0 and reg_tab.first.is_visible():
        # Click the tab/mode switch if it's not a submit button
        first_reg = reg_tab.first
        btn_type = first_reg.get_attribute("type")
        if btn_type != "submit":
            first_reg.click()
            page.wait_for_timeout(150)

    username_input = _locate_form_input(page, _RE_USERNAME_FIELD, input_type="text")
    if username_input is None:
        raise AssertionError("Registration username input not found on AuthScreen.")
    username_input.fill(username)

    if display_name is not None:
        # Locate display name input distinct from username input
        nick_candidates = page.get_by_label(_RE_DISPLAY_NAME_FIELD).or_(
            page.get_by_placeholder(_RE_DISPLAY_NAME_FIELD)
        )
        for idx in range(nick_candidates.count()):
            cand = nick_candidates.nth(idx)
            try:
                if cand.is_visible() and cand.input_value() != username:
                    cand.fill(display_name)
                    break
            except Exception:
                continue

    pw_inputs = page.locator('input[type="password"]')
    if pw_inputs.count() == 0:
        raise AssertionError("Registration password input not found on AuthScreen.")
    pw_inputs.first.fill(password)
    if pw_inputs.count() > 1 and pw_inputs.nth(1).is_visible():
        pw_inputs.nth(1).fill(password)

    if invite_code is not None:
        invite_input = _locate_form_input(page, _RE_INVITE_FIELD)
        if invite_input is None:
            raise AssertionError("Invite code input not found on AuthScreen during registration.")
        invite_input.fill(invite_code)

    auth_dialog = page.get_by_role("dialog", name="계정 로그인 및 회원가입")
    submit_btn = auth_dialog.locator('form button[type="submit"]')
    if submit_btn.count() == 0:
        raise AssertionError("Registration submit button not found on AuthScreen.")
    submit_btn.click()

    try:
        auth_dialog.wait_for(state="hidden", timeout=timeout_ms)
        _main_nav_locator(page).first.wait_for(state="visible", timeout=timeout_ms)
    except Exception as exc:
        body_snippet = page.locator("body").inner_text()[:400]
        raise AssertionError(
            f"Registration via UI did not reach main app shell for user={username!r}. "
            f"Visible page text: {body_snippet!r}"
        ) from exc

    if dismiss_tutorial:
        dismiss_tutorial_if_open(page)


def login_user_ui(
    page: Page,
    base_url: str,
    username: str,
    password: str,
    dismiss_tutorial: bool = True,
    timeout_ms: int = 15000,
) -> None:
    """Log in an existing user via the real AuthScreen UI form."""
    _ensure_auth_screen_visible(page, base_url, timeout_ms=timeout_ms)

    login_tab = page.get_by_role("tab", name=_RE_LOGIN_TAB).or_(
        page.get_by_role("button", name=_RE_LOGIN_TAB)
    )
    if login_tab.count() > 0 and login_tab.first.is_visible():
        if login_tab.first.get_attribute("type") != "submit":
            login_tab.first.click()
            page.wait_for_timeout(150)

    username_input = _locate_form_input(page, _RE_USERNAME_FIELD, input_type="text")
    if username_input is None:
        raise AssertionError("Login username input not found on AuthScreen.")
    username_input.fill(username)

    pw_input = _locate_form_input(page, _RE_PASSWORD_FIELD, input_type="password")
    if pw_input is None:
        raise AssertionError("Login password input not found on AuthScreen.")
    pw_input.fill(password)

    auth_dialog = page.get_by_role("dialog", name="계정 로그인 및 회원가입")
    submit_btn = auth_dialog.locator('form button[type="submit"]')
    if submit_btn.count() == 0:
        raise AssertionError("Login submit button not found on AuthScreen.")
    submit_btn.click()

    try:
        auth_dialog.wait_for(state="hidden", timeout=timeout_ms)
        _main_nav_locator(page).first.wait_for(state="visible", timeout=timeout_ms)
    except Exception as exc:
        body_snippet = page.locator("body").inner_text()[:400]
        raise AssertionError(
            f"Login via UI did not reach main app shell for user={username!r}. "
            f"Visible page text: {body_snippet!r}"
        ) from exc

    if dismiss_tutorial:
        dismiss_tutorial_if_open(page)


def open_account_sheet(page: Page, timeout_ms: int = 8000) -> Locator:
    """Open the AccountSheet dialog from the top header and return its dialog Locator."""
    existing = page.get_by_role("dialog", name=_RE_ACCOUNT_DIALOG)
    if existing.count() > 0 and existing.first.is_visible():
        return existing.first

    header = page.locator("header").first
    trigger = header.get_by_role("button", name=_RE_ACCOUNT_TRIGGER)
    if trigger.count() == 0 or not trigger.first.is_visible():
        # Fallback: last non-nav, non-logo, non-tutorial button in header
        candidates = header.locator("button")
        clicked = False
        for idx in range(candidates.count() - 1, -1, -1):
            btn = candidates.nth(idx)
            try:
                if not btn.is_visible():
                    continue
                label = (btn.get_attribute("aria-label") or "") + " " + (btn.inner_text() or "")
                if re.search(r"read:on|홈|지문|유형연습|튜토리얼|사용법|도움말|\?", label):
                    continue
                btn.click()
                clicked = True
                break
            except Exception:
                continue
        if not clicked:
            raise AssertionError(
                "AccountSheet trigger button not found in <header>. "
                "Account/Profile button (F-08) must be accessible from header."
            )
    else:
        trigger.first.click()

    dialog = page.get_by_role("dialog", name=_RE_ACCOUNT_DIALOG)
    try:
        dialog.first.wait_for(state="visible", timeout=timeout_ms)
        return dialog.first
    except Exception as exc:
        raise AssertionError("AccountSheet dialog did not open after clicking header account button.") from exc


def open_vocab_modal(page: Page, timeout_ms: int = 8000) -> Locator:
    """Open VocabManagerModal and return its dialog Locator."""
    dialog = page.get_by_role("dialog", name=_RE_VOCAB_DIALOG)
    if dialog.count() > 0 and dialog.first.is_visible():
        return dialog.first

    trigger = page.get_by_role("button", name=_RE_VOCAB_TRIGGER)
    if trigger.count() == 0 or not trigger.first.is_visible():
        raise AssertionError(
            "VocabManagerModal trigger button ('단어장'/'어휘 관리'/'등급') not visible on current screen."
        )
    trigger.first.click()
    dialog.first.wait_for(state="visible", timeout=timeout_ms)
    return dialog.first


# ---------------------------------------------------------------------------
# Opaque-box Layout, Cobalt Theme, Tap Target & 0px CLS Assertions
# ---------------------------------------------------------------------------


def _ctx_prefix(label: str) -> str:
    return f"[{label}] " if label else ""


def assert_no_select_elements(page: Page, label: str = "") -> None:
    """Assert zero native <select> elements exist anywhere in the DOM."""
    count = page.locator("select").count()
    if count != 0:
        raise AssertionError(
            f"{_ctx_prefix(label)}Found {count} forbidden native <select> element(s) on {page.url}; "
            "horizontal pill bars (.pick / .pick.sec-pick) must be used instead."
        )


def assert_no_horizontal_overflow(page: Page, label: str = "") -> None:
    """Assert documentElement.scrollWidth <= window.innerWidth (0px horizontal leak)."""
    metrics = page.evaluate(
        """() => {
            const innerW = window.innerWidth;
            const docScrollW = document.documentElement.scrollWidth;
            const bodyScrollW = document.body ? document.body.scrollWidth : 0;
            const offenders = [];
            if (docScrollW > innerW) {
                for (const el of document.querySelectorAll('*')) {
                    const style = getComputedStyle(el);
                    if (style.display === 'none' || style.visibility === 'hidden') continue;
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0 && r.right > innerW + 1) {
                        offenders.push({
                            tag: el.tagName.toLowerCase(),
                            cls: (el.className && typeof el.className === 'string') ? el.className.slice(0, 60) : '',
                            right: Math.round(r.right * 10) / 10,
                            width: Math.round(r.width * 10) / 10,
                            text: (el.innerText || '').trim().slice(0, 40),
                        });
                        if (offenders.length >= 5) break;
                    }
                }
            }
            return { innerW, docScrollW, bodyScrollW, offenders };
        }"""
    )
    if metrics["docScrollW"] > metrics["innerW"]:
        raise AssertionError(
            f"{_ctx_prefix(label)}Horizontal overflow detected: "
            f"documentElement.scrollWidth={metrics['docScrollW']}px > innerWidth={metrics['innerW']}px "
            f"(offenders={metrics['offenders']})"
        )


def _normalize_rgb(page: Page, css_color: str) -> str:
    return str(
        page.evaluate(
            """(val) => {
                if (!val) return '';
                const el = document.createElement('span');
                el.style.color = val;
                document.body.appendChild(el);
                const rgb = getComputedStyle(el).color;
                el.remove();
                return rgb;
            }""",
            css_color,
        )
    )


def assert_cobalt_theme(page: Page, label: str = "") -> None:
    """Assert Cobalt theme CSS tokens (#1f2de6 accent, #eef0f3 bg, #ffffff paper) & Pretendard font."""
    info = page.evaluate(
        """() => {
            const root = getComputedStyle(document.documentElement);
            const body = getComputedStyle(document.body);
            return {
                accent: root.getPropertyValue('--accent').trim(),
                bg: root.getPropertyValue('--bg').trim(),
                paper: root.getPropertyValue('--paper').trim(),
                bodyBg: body.backgroundColor,
                fontFamily: body.fontFamily,
            };
        }"""
    )
    accent_rgb = _normalize_rgb(page, info["accent"])
    bg_rgb = _normalize_rgb(page, info["bg"])
    paper_rgb = _normalize_rgb(page, info["paper"])

    errors: list[str] = []
    if accent_rgb != "rgb(31, 45, 230)":
        errors.append(f"--accent expected #1f2de6 (rgb(31, 45, 230)), got {info['accent']!r} ({accent_rgb})")
    if bg_rgb != "rgb(238, 240, 243)":
        errors.append(f"--bg expected #eef0f3 (rgb(238, 240, 243)), got {info['bg']!r} ({bg_rgb})")
    if paper_rgb != "rgb(255, 255, 255)":
        errors.append(f"--paper expected #ffffff (rgb(255, 255, 255)), got {info['paper']!r} ({paper_rgb})")
    if info["bodyBg"] != "rgb(238, 240, 243)":
        errors.append(f"body backgroundColor expected rgb(238, 240, 243), got {info['bodyBg']!r}")
    if "pretendard" not in info["fontFamily"].lower():
        errors.append(f"body fontFamily expected Pretendard, got {info['fontFamily']!r}")

    if errors:
        raise AssertionError(f"{_ctx_prefix(label)}Cobalt theme check failed: " + "; ".join(errors))


def assert_dock_within_viewport(page: Page, label: str = "") -> None:
    """When .dock is visible, assert it and all visible child buttons stay inside viewport bounds."""
    dock = page.locator(".dock")
    if dock.count() == 0 or not dock.first.is_visible():
        return

    report = page.evaluate(
        """() => {
            const dock = document.querySelector('.dock');
            if (!dock) return null;
            const style = getComputedStyle(dock);
            if (style.display === 'none' || style.visibility === 'hidden') return null;
            const r = dock.getBoundingClientRect();
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const clippedButtons = [];
            for (const btn of dock.querySelectorAll('button')) {
                const bs = getComputedStyle(btn);
                if (bs.display === 'none' || bs.visibility === 'hidden') continue;
                const br = btn.getBoundingClientRect();
                if (br.width === 0 || br.height === 0) continue;
                if (br.left < -1 || br.right > vw + 1 || br.bottom > vh + 1) {
                    clippedButtons.push({
                        text: (btn.innerText || btn.getAttribute('aria-label') || '').trim(),
                        left: Math.round(br.left * 10) / 10,
                        right: Math.round(br.right * 10) / 10,
                        bottom: Math.round(br.bottom * 10) / 10,
                    });
                }
            }
            return {
                left: r.left,
                right: r.right,
                top: r.top,
                bottom: r.bottom,
                scrollWidth: dock.scrollWidth,
                clientWidth: dock.clientWidth,
                vw,
                vh,
                clippedButtons,
            };
        }"""
    )
    if report is None:
        return

    issues: list[str] = []
    if report["left"] < -1 or report["right"] > report["vw"] + 1:
        issues.append(
            f"dock horizontal bounds [{report['left']:.1f}, {report['right']:.1f}] exceed [0, {report['vw']}]"
        )
    if report["top"] < 0 or report["bottom"] > report["vh"] + 1:
        issues.append(
            f"dock vertical bounds [{report['top']:.1f}, {report['bottom']:.1f}] exceed [0, {report['vh']}]"
        )
    if report["clippedButtons"]:
        issues.append(f"dock buttons clipped outside viewport: {report['clippedButtons']}")
    if issues:
        raise AssertionError(f"{_ctx_prefix(label)}Bottom dock viewport check failed: " + "; ".join(issues))


def assert_two_column_lr(page: Page, label: str = "") -> None:
    """Assert 2-column side-by-side EN/KO reading layout (.sheet.lr) is preserved."""
    result = page.evaluate(
        """() => {
            const sheet = document.querySelector('.sheet.lr');
            if (!sheet) return { ok: false, reason: 'No .sheet.lr element found in DOM' };
            const vw = window.innerWidth;

            // Paired mode (.pair-row -> .pair-cell.en + .pair-cell.ko)
            const rows = Array.from(sheet.querySelectorAll('.pair-row'));
            if (rows.length > 0) {
                for (const row of rows.slice(0, 5)) {
                    const en = row.querySelector('.pair-cell.en');
                    const ko = row.querySelector('.pair-cell.ko');
                    if (!en || !ko) continue;
                    const er = en.getBoundingClientRect();
                    const kr = ko.getBoundingClientRect();
                    if (er.width === 0 || kr.width === 0) continue;
                    return {
                        ok: true,
                        mode: 'paired',
                        vw,
                        en: { left: er.left, right: er.right, top: er.top, width: er.width },
                        ko: { left: kr.left, right: kr.right, top: kr.top, width: kr.width },
                    };
                }
            }

            // Separate mode (.col.en + .col.ko)
            const enCol = sheet.querySelector('.col.en');
            const koCol = sheet.querySelector('.col.ko');
            if (enCol && koCol) {
                const er = enCol.getBoundingClientRect();
                const kr = koCol.getBoundingClientRect();
                return {
                    ok: true,
                    mode: 'separate',
                    vw,
                    en: { left: er.left, right: er.right, top: er.top, width: er.width },
                    ko: { left: kr.left, right: kr.right, top: kr.top, width: kr.width },
                };
            }
            return { ok: false, reason: 'No visible EN/KO columns found inside .sheet.lr' };
        }"""
    )

    if not result["ok"]:
        raise AssertionError(f"{_ctx_prefix(label)}2-column layout check failed: {result['reason']}")

    en = result["en"]
    ko = result["ko"]
    errors: list[str] = []
    if en["right"] > ko["left"] + 2:
        errors.append(f"EN column right ({en['right']:.1f}) overlaps KO column left ({ko['left']:.1f})")
    if abs(en["top"] - ko["top"]) > 4:
        errors.append(f"EN top ({en['top']:.1f}) and KO top ({ko['top']:.1f}) are not aligned side-by-side")
    if abs(en["width"] - ko["width"]) > 10:
        errors.append(f"EN width ({en['width']:.1f}) and KO width ({ko['width']:.1f}) are not roughly equal 1fr 1fr")
    min_col_w = 120.0 if result["vw"] <= 400 else 200.0
    if en["width"] < min_col_w or ko["width"] < min_col_w:
        errors.append(
            f"Columns too narrow at vw={result['vw']}: en={en['width']:.1f}px, ko={ko['width']:.1f}px (min {min_col_w}px)"
        )
    if errors:
        raise AssertionError(
            f"{_ctx_prefix(label)}2-column .sheet.lr ({result['mode']}) geometry check failed: " + "; ".join(errors)
        )


def measure_recall_cls(page: Page, reveal_action: Callable[[], None]) -> dict[str, float]:
    """Measure layout shift during a 체화 reveal action using PerformanceObserver + [data-sidx]/.sheet geometry."""
    before = page.evaluate(
        """() => {
            window.__readonClsEntries = [];
            try {
                if (window.__readonClsObserver) {
                    window.__readonClsObserver.disconnect();
                }
                const obs = new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        window.__readonClsEntries.push({
                            value: entry.value || 0,
                            hadRecentInput: Boolean(entry.hadRecentInput),
                            startTime: entry.startTime || 0,
                        });
                    }
                });
                obs.observe({ type: 'layout-shift', buffered: true });
                window.__readonClsObserver = obs;
            } catch (e) {
                window.__readonClsObserver = null;
            }
            const t0 = performance.now();
            const sheet = document.querySelector('.sheet');
            const sheetRect = sheet ? sheet.getBoundingClientRect() : null;
            const sy = window.scrollY;
            const sents = {};
            for (const el of document.querySelectorAll('[data-sidx]')) {
                const idx = el.getAttribute('data-sidx');
                const r = el.getBoundingClientRect();
                sents[idx] = { docTop: r.top + sy, height: r.height };
            }
            return {
                t0,
                sheetHeight: sheetRect ? sheetRect.height : 0,
                scrollHeight: document.documentElement.scrollHeight,
                sents,
            };
        }"""
    )

    reveal_action()

    # Wait 2 animation frames so browser layout & PerformanceObserver flush cleanly
    page.evaluate(
        "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))))"
    )

    after = page.evaluate(
        """(t0) => {
            const entries = (window.__readonClsEntries || []).filter(e => e.startTime >= t0 - 5);
            if (window.__readonClsObserver) {
                try { window.__readonClsObserver.disconnect(); } catch (_) {}
                window.__readonClsObserver = null;
            }
            const clsScore = entries.reduce((acc, e) => acc + (e.value || 0), 0);
            const clsNoInput = entries.filter(e => !e.hadRecentInput).reduce((acc, e) => acc + (e.value || 0), 0);
            const sheet = document.querySelector('.sheet');
            const sheetRect = sheet ? sheet.getBoundingClientRect() : null;
            const sy = window.scrollY;
            const sents = {};
            for (const el of document.querySelectorAll('[data-sidx]')) {
                const idx = el.getAttribute('data-sidx');
                const r = el.getBoundingClientRect();
                sents[idx] = { docTop: r.top + sy, height: r.height };
            }
            return {
                clsScore,
                clsNoInput,
                sheetHeight: sheetRect ? sheetRect.height : 0,
                scrollHeight: document.documentElement.scrollHeight,
                sents,
            };
        }""",
        before["t0"],
    )

    max_y_delta = 0.0
    max_h_delta = 0.0
    common = 0
    for idx, b_rect in before["sents"].items():
        if idx in after["sents"]:
            common += 1
            a_rect = after["sents"][idx]
            max_y_delta = max(max_y_delta, abs(a_rect["docTop"] - b_rect["docTop"]))
            max_h_delta = max(max_h_delta, abs(a_rect["height"] - b_rect["height"]))

    return {
        "cls_score": float(after["clsScore"]),
        "cls_without_recent_input": float(after["clsNoInput"]),
        "sheet_height_delta": abs(float(after["sheetHeight"]) - float(before["sheetHeight"])),
        "scroll_height_delta": abs(float(after["scrollHeight"]) - float(before["scrollHeight"])),
        "max_sentence_y_delta": max_y_delta,
        "max_sentence_height_delta": max_h_delta,
        "sentence_count": float(common),
    }


def assert_viewport_health(page: Page, label: str = "", check_cobalt: bool = True) -> None:
    """Run standard viewport health checks: no <select>, no overflow, Cobalt theme, dock bounds."""
    assert_no_select_elements(page, label=label)
    assert_no_horizontal_overflow(page, label=label)
    if check_cobalt:
        assert_cobalt_theme(page, label=label)
    assert_dock_within_viewport(page, label=label)


def assert_min_tap_targets(
    page: Page,
    locator_or_selector: Locator | str,
    min_px: float = 44.0,
    label: str = "",
) -> None:
    """Assert every visible element matching locator_or_selector meets min_px tap target size."""
    loc = page.locator(locator_or_selector) if isinstance(locator_or_selector, str) else locator_or_selector
    count = loc.count()
    visible_checked = 0
    violations: list[str] = []

    for idx in range(count):
        el = loc.nth(idx)
        try:
            if not el.is_visible():
                continue
            box = el.bounding_box()
            if box is None:
                continue
            visible_checked += 1
            w, h = float(box["width"]), float(box["height"])
            if h < min_px - 0.5 or w < min_px - 0.5:
                desc = (
                    el.get_attribute("aria-label")
                    or (el.inner_text() or "").strip().replace("\n", " ")[:30]
                    or f"nth({idx})"
                )
                violations.append(f"{desc!r} ({w:.1f}x{h:.1f}px < {min_px:.0f}px)")
        except Exception:
            continue

    if visible_checked == 0:
        raise AssertionError(
            f"{_ctx_prefix(label)}assert_min_tap_targets matched 0 visible elements for {locator_or_selector!r}."
        )
    if violations:
        raise AssertionError(
            f"{_ctx_prefix(label)}Tap target(s) below {min_px:.0f}px minimum: " + ", ".join(violations)
        )


__all__ = [
    "VIEWPORT_MOBILE_360",
    "VIEWPORT_MOBILE_390",
    "VIEWPORT_DESKTOP_1280",
    "HarnessPreflightError",
    "free_port",
    "free_port_pair",
    "ensure_dist_built",
    "WranglerServer",
    "ApiResponse",
    "ApiClient",
    "NodeResult",
    "NodeRunner",
    "BrowserManager",
    "PageDiagnostics",
    "attach_page_diagnostics",
    "goto_app",
    "dismiss_tutorial_if_open",
    "enter_app_as_guest",
    "register_user_ui",
    "login_user_ui",
    "open_account_sheet",
    "open_vocab_modal",
    "assert_no_select_elements",
    "assert_no_horizontal_overflow",
    "assert_cobalt_theme",
    "assert_dock_within_viewport",
    "assert_two_column_lr",
    "measure_recall_cls",
    "assert_viewport_health",
    "assert_min_tap_targets",
]
