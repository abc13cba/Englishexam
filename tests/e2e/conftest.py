"""Pure-Python E2E fixtures, shared context, and unittest.TestCase base class.

Zero pytest imports — designed for Python 3.12 stdlib `unittest` and `tests/e2e/run-e2e.py`.
"""

from __future__ import annotations

import contextlib
import functools
import os
import re
import sys
import unittest
import uuid
from pathlib import Path
from typing import Any, Callable, Iterator, TypeVar

from playwright.sync_api import BrowserContext, Page

from tests.e2e import REPO_ROOT
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    ApiClient,
    BrowserManager,
    NodeRunner,
    PageDiagnostics,
    WranglerServer,
    attach_page_diagnostics,
)

# Ensure alias consistency whether callers import `tests.e2e.conftest` or `conftest`
sys.modules.setdefault("conftest", sys.modules[__name__])
if "tests.e2e.harness" in sys.modules:
    sys.modules.setdefault("harness", sys.modules["tests.e2e.harness"])

F = TypeVar("F", bound=Callable[..., Any])


class E2EContext:
    """Runtime context shared across tests within a tier and reset cleanly between tiers."""

    def __init__(self) -> None:
        env_base = (os.environ.get("E2E_BASE_URL") or "").strip() or None
        env_invite = (os.environ.get("E2E_INVITE_CODE") or "").strip() or None

        self.repo_root: Path = REPO_ROOT
        self.base_url: str | None = env_base.rstrip("/") if env_base else None
        self.is_local_managed: bool = self.base_url is None
        self.invite_code: str | None = env_invite
        self.artifacts_dir: Path | None = None
        self.build_mode: str = "auto"
        self.startup_timeout: float = 30.0
        self.current_tier: int | None = None

        self._server: WranglerServer | None = None
        self._browser_manager: BrowserManager | None = None
        self._cached_admin: dict[str, dict[str, Any]] = {}

    def configure(
        self,
        *,
        base_url: str | None = None,
        invite_code: str | None = None,
        artifacts_dir: Path | str | None = None,
        build_mode: str = "auto",
        startup_timeout: float = 30.0,
        repo_root: Path | str = REPO_ROOT,
    ) -> None:
        self.reset_tier_resources()
        self.repo_root = Path(repo_root).resolve()
        cleaned_url = (base_url or "").strip() or None
        self.base_url = cleaned_url.rstrip("/") if cleaned_url else None
        self.is_local_managed = self.base_url is None
        self.invite_code = (invite_code or "").strip() or None
        self.artifacts_dir = Path(artifacts_dir).resolve() if artifacts_dir else None
        self.build_mode = build_mode
        self.startup_timeout = startup_timeout

    def ensure_server(self) -> WranglerServer:
        """Lazily start (or probe external) WranglerServer for the active tier."""
        if self._server is not None:
            return self._server

        prefix = f"readon_e2e_t{self.current_tier}_" if self.current_tier is not None else "readon_e2e_"
        # If run-e2e.py already built dist for build_mode="always", avoid rebuilding every tier
        effective_build = self.build_mode
        if effective_build == "always" and (self.repo_root / "dist" / "index.html").is_file():
            effective_build = "auto"

        srv = WranglerServer(
            repo_root=self.repo_root,
            base_url=None if self.is_local_managed else self.base_url,
            build_mode=effective_build,
            startup_timeout=self.startup_timeout,
            persist_prefix=prefix,
        )
        srv.start()
        self._server = srv
        if self.is_local_managed:
            self.base_url = srv.base_url
        return srv

    def ensure_browser(self) -> BrowserManager:
        """Lazily start a shared headless Chromium BrowserManager for the active tier."""
        if self._browser_manager is None:
            self._browser_manager = BrowserManager(headless=True)
        self._browser_manager.start()
        return self._browser_manager

    def ensure_admin_and_invite(self, base_url: str | None = None) -> dict[str, Any]:
        """Return cached (or freshly bootstrapped) admin credentials and active inviteCode.

        Returns a dict: `{"username": str|None, "password": str|None, "user": dict|None, "inviteCode": str|None}`.
        """
        target_url = (base_url or self.ensure_server().base_url).rstrip("/")
        if target_url in self._cached_admin:
            return dict(self._cached_admin[target_url])

        client = ApiClient(target_url)
        health = client.get("/api/health")
        if health.status != 200 or not isinstance(health.json_data, dict):
            raise AssertionError(
                f"Cannot bootstrap admin: GET {target_url}/api/health returned HTTP {health.status} "
                f"({health.content_type}): {health.text[:250]}"
            )

        has_admin = bool(health.json_data.get("hasAdmin"))
        if not has_admin:
            username = f"adm_{uuid.uuid4().hex[:8]}"
            password = f"pw_{uuid.uuid4().hex[:8]}"
            reg = client.post(
                "/api/auth/register",
                json_body={
                    "username": username,
                    "displayName": "E2E Admin",
                    "password": password,
                },
            )
            if reg.status != 201 or not isinstance(reg.json_data, dict):
                raise AssertionError(
                    f"Admin bootstrap failed: POST /api/auth/register returned HTTP {reg.status}: {reg.text[:300]}"
                )
            invite = reg.json_data.get("inviteCode")
            if not invite:
                admin_list = client.get("/api/admin/users")
                if admin_list.status == 200 and isinstance(admin_list.json_data, dict):
                    invite = admin_list.json_data.get("inviteCode")
            info = {
                "username": username,
                "password": password,
                "user": reg.json_data.get("user"),
                "inviteCode": invite,
            }
            self._cached_admin[target_url] = info
            if self._server is not None and target_url == self._server.base_url:
                self._server.has_admin = True
            return dict(info)

        # Admin already exists (e.g. external --base-url mode): use configured invite code
        info = {
            "username": None,
            "password": None,
            "user": None,
            "inviteCode": self.invite_code,
        }
        self._cached_admin[target_url] = info
        return dict(info)

    def reset_tier_resources(self) -> None:
        """Tear down per-tier BrowserManager, WranglerServer, and cached admin credentials."""
        if self._browser_manager is not None:
            try:
                self._browser_manager.stop()
            finally:
                self._browser_manager = None

        if self._server is not None:
            try:
                self._server.stop()
            finally:
                self._server = None

        self._cached_admin.clear()
        if self.is_local_managed:
            self.base_url = None


CTX: E2EContext = E2EContext()


def get_context() -> E2EContext:
    """Return the active E2EContext singleton."""
    return CTX


def requires_fresh_db(fn: F) -> F:
    """Decorator for tests requiring a fresh empty D1 DB (`hasAdmin == False`).

    - Local managed mode: ALWAYS runs (tests use `self.ephemeral_server()` for isolated D1).
    - External `--base-url` mode: skips cleanly ONLY when remote `hasAdmin` is already `True`.
    """

    @functools.wraps(fn)
    def _wrapped(self: "E2ETestCase", *args: Any, **kwargs: Any) -> Any:
        ctx = get_context()
        if not ctx.is_local_managed:
            srv = ctx.ensure_server()
            if srv.api_ready and srv.has_admin is True:
                self.skipTest(
                    "Requires fresh empty D1 database (external --base-url already has an admin user)."
                )
        return fn(self, *args, **kwargs)

    return _wrapped  # type: ignore[return-value]


class E2ETestCase(unittest.TestCase):
    """Base unittest.TestCase providing isolated BrowserContexts, ApiClients, and strict diagnostics."""

    allow_console_errors: bool = False
    allow_server_5xx: bool = False
    allow_failed_assets: bool = False

    def setUp(self) -> None:
        super().setUp()
        self.allow_console_errors = False
        self.allow_server_5xx = False
        self.allow_failed_assets = False
        self._contexts: list[BrowserContext] = []
        self._page_diags: list[tuple[Page, PageDiagnostics]] = []
        self._ephemeral_servers: list[WranglerServer] = []

    def tearDown(self) -> None:
        already_failed = self._test_already_failed_or_skipped()
        diag_errors: list[str] = []

        for idx, (page, diag) in enumerate(self._page_diags):
            if diag.pageerrors:
                diag_errors.append(f"page[{idx}] uncaught pageerror(s): {diag.pageerrors}")
            if not self.allow_console_errors and diag.console_errors:
                diag_errors.append(f"page[{idx}] console.error(s): {diag.console_errors}")
            if not self.allow_server_5xx and diag.server_5xx:
                diag_errors.append(f"page[{idx}] HTTP 5xx response(s): {diag.server_5xx}")
            if not self.allow_failed_assets and diag.failed_assets:
                diag_errors.append(f"page[{idx}] failed static asset(s): {diag.failed_assets}")

            if self.ctx.artifacts_dir and (already_failed or diag_errors):
                self._save_page_artifact(page, diag, idx)

        bm = self.ctx._browser_manager
        for ctx in self._contexts:
            if bm is not None:
                bm.close_context(ctx)
            else:
                try:
                    ctx.close()
                except Exception:
                    pass
        self._contexts.clear()
        self._page_diags.clear()

        for srv in self._ephemeral_servers:
            try:
                srv.stop()
            except Exception:
                pass
        self._ephemeral_servers.clear()

        super().tearDown()

        if diag_errors and not already_failed:
            self.fail("Unexpected browser/runtime diagnostics detected: " + " | ".join(diag_errors))

    def _test_already_failed_or_skipped(self) -> bool:
        outcome = getattr(self, "_outcome", None)
        result = getattr(outcome, "result", None) if outcome is not None else None
        if result is None:
            return False
        for bucket_name in ("failures", "errors", "skipped"):
            bucket = getattr(result, bucket_name, ())
            for entry in bucket:
                if entry and entry[0] is self:
                    return True
        return False

    def _save_page_artifact(self, page: Page, diag: PageDiagnostics, idx: int) -> None:
        if not self.ctx.artifacts_dir:
            return
        try:
            self.ctx.artifacts_dir.mkdir(parents=True, exist_ok=True)
            safe_id = re.sub(r"[^A-Za-z0-9_.-]+", "_", self.id())
            png_path = self.ctx.artifacts_dir / f"{safe_id}_p{idx}.png"
            log_path = self.ctx.artifacts_dir / f"{safe_id}_p{idx}.diag.txt"
            if not page.is_closed():
                page.screenshot(path=str(png_path), full_page=True)
            log_path.write_text(
                f"test: {self.id()}\nurl: {page.url if not page.is_closed() else '<closed>'}\n"
                f"diagnostics: {diag.summary()}\n",
                encoding="utf-8",
            )
        except Exception:
            pass

    @property
    def ctx(self) -> E2EContext:
        return get_context()

    @property
    def server(self) -> WranglerServer:
        return self.ctx.ensure_server()

    @property
    def base_url(self) -> str:
        return self.server.base_url

    def require_api(self, server: WranglerServer | None = None) -> WranglerServer:
        """Strictly assert that the Worker /api/* backend is ready (NEVER skips)."""
        srv = server or self.server
        if not srv.api_ready:
            reason = srv.api_unavailable_reason or "GET /api/health did not return 200 application/json {ok:true, db:'ok'}"
            logs = srv.tail_logs(25)
            log_block = f"\n--- wrangler.log tail ---\n{logs}" if logs else ""
            self.fail(
                f"Backend Worker API requirement not met at {srv.base_url}: {reason}{log_block}"
            )
        return srv

    def new_api_client(self, base_url: str | None = None) -> ApiClient:
        """Return a fresh ApiClient with its own isolated CookieJar."""
        return ApiClient(base_url or self.base_url)

    def new_page(
        self,
        viewport: dict[str, int] = VIEWPORT_DESKTOP_1280,
        base_url: str | None = None,
        *,
        show_exam_strategy: bool = False,
        **context_kwargs: Any,
    ) -> Page:
        """Create a fresh isolated BrowserContext + Page with automatic diagnostics & cleanup."""
        bm = self.ctx.ensure_browser()
        kwargs = dict(context_kwargs)
        if base_url is not None:
            kwargs.setdefault("base_url", base_url)
        context = bm.new_context(viewport=viewport, **kwargs)
        self._contexts.append(context)
        page = context.new_page()
        if not show_exam_strategy:
            # Other journeys start with today's strategy reminder already acknowledged.
            page.add_init_script("""(() => {
                try {
                    const calendar = new Intl.DateTimeFormat('sv-SE', {
                        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
                    });
                    localStorage.setItem('readon-exam-strategy-dismissed-day', calendar.format());
                } catch {}
            })()""")
        diag = attach_page_diagnostics(page)
        self._page_diags.append((page, diag))
        return page

    def page_diagnostics(self, page: Page) -> PageDiagnostics | None:
        """Return the PageDiagnostics instance attached to a page created via new_page()."""
        for p, diag in self._page_diags:
            if p is page:
                return diag
        return None

    @contextlib.contextmanager
    def ephemeral_server(self, startup_timeout: float = 30.0) -> Iterator[WranglerServer]:
        """Yield a brand-new isolated WranglerServer with fresh D1 persistence (local mode).

        In external `--base-url` mode, yields the configured external server without stopping it.
        """
        if not self.ctx.is_local_managed:
            yield self.ctx.ensure_server()
            return

        effective_build = (
            "never"
            if (self.ctx.repo_root / "dist" / "index.html").is_file()
            else self.ctx.build_mode
        )
        srv = WranglerServer.ephemeral(
            repo_root=self.ctx.repo_root,
            startup_timeout=startup_timeout,
            build_mode=effective_build,
        )
        self._ephemeral_servers.append(srv)
        try:
            srv.start()
            yield srv
        finally:
            try:
                srv.stop()
            finally:
                if srv in self._ephemeral_servers:
                    self._ephemeral_servers.remove(srv)

    def node_runner(self) -> NodeRunner:
        """Return a NodeRunner bound to the repository root."""
        return NodeRunner(self.ctx.repo_root)

    def unique_username(self, prefix: str = "u") -> str:
        """Generate a unique valid lowercase username (2-20 chars)."""
        clean_prefix = re.sub(r"[^a-z0-9_-]", "", prefix.lower())[:10] or "u"
        return f"{clean_prefix}_{uuid.uuid4().hex[:8]}"

    def ensure_admin_and_invite(self, base_url: str | None = None) -> dict[str, Any]:
        """Ensure an admin user exists on the target server and return admin/invite info."""
        if base_url is None:
            self.require_api()
        return self.ctx.ensure_admin_and_invite(base_url=base_url)


__all__ = [
    "E2EContext",
    "CTX",
    "get_context",
    "requires_fresh_db",
    "E2ETestCase",
]
