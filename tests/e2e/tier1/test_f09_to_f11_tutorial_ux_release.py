"""Tier 1 E2E Tests: F-09 (TutorialModal), F-10 (Cobalt Mobile-First UX & 0px CLS), F-11 (Release Readiness).

Covers 15 isolated happy-path tests:
- T1-F09-01..05 (F-09)
- T1-F10-01..05 (F-10)
- T1-F11-01..05 (F-11)
"""

from __future__ import annotations

import json
import re
import tempfile
import time
from pathlib import Path

from playwright.sync_api import Locator, Page

from tests.e2e import REPO_ROOT
from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    VIEWPORT_MOBILE_360,
    VIEWPORT_MOBILE_390,
    assert_cobalt_theme,
    assert_dock_within_viewport,
    assert_no_horizontal_overflow,
    assert_no_select_elements,
    assert_two_column_lr,
    dismiss_tutorial_if_open,
    enter_app_as_guest,
    measure_recall_cls,
    open_account_sheet,
    open_vocab_modal,
)

_RE_TUTORIAL_NAME = re.compile(r"튜토리얼|사용법|시작\s*가이드|가이드|read:on", re.I)


def _nav_button(page: Page, name: str) -> Locator:
    return page.get_by_role("navigation", name="주요 메뉴").get_by_role("button", name=name)


def _practice_tab(page: Page, pattern: re.Pattern[str] | str) -> Locator:
    tablist = page.get_by_role("tablist", name="유형 선택")
    return tablist.get_by_role("tab", name=pattern).or_(tablist.get_by_role("button", name=pattern))


def _source_tab(page: Page, name: str) -> Locator:
    tablist = page.get_by_role("tablist", name="출처 선택")
    return tablist.get_by_role("tab", name=name).or_(tablist.get_by_role("button", name=name))


def _wait_for_tutorial_dialog(page: Page, timeout_ms: int = 5000) -> Locator:
    deadline = time.monotonic() + (timeout_ms / 1000.0)
    while time.monotonic() < deadline:
        named = page.get_by_role("dialog", name=_RE_TUTORIAL_NAME)
        if named.count() > 0 and named.first.is_visible():
            return named.first
        any_dialogs = page.get_by_role("dialog")
        for i in range(any_dialogs.count()):
            cand = any_dialogs.nth(i)
            try:
                if cand.is_visible() and re.search(r"튜토리얼|사용법|1\s*/\s*4|가이드", cand.inner_text(timeout=300)):
                    return cand
            except Exception:
                continue
        page.wait_for_timeout(120)
    raise AssertionError(
        "TutorialModal (role='dialog') did not become visible within "
        f"{timeout_ms}ms (F-09 first-visit / replay tutorial requirement)."
    )


def _extract_tutorial_seen_version(page: Page) -> int | None:
    storage: dict[str, str] = page.evaluate(
        "() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k) || '']))"
    )
    for k, v in storage.items():
        if "tutorial" in k.lower():
            try:
                parsed = json.loads(v)
                if isinstance(parsed, (int, float)):
                    return int(parsed)
                if isinstance(parsed, dict) and isinstance(parsed.get("tutorialSeenVersion"), (int, float)):
                    return int(parsed["tutorialSeenVersion"])
            except (ValueError, TypeError):
                if v.strip().isdigit():
                    return int(v.strip())
        try:
            parsed = json.loads(v)
            if isinstance(parsed, dict):
                if isinstance(parsed.get("tutorialSeenVersion"), (int, float)):
                    return int(parsed["tutorialSeenVersion"])
                us = parsed.get("userState")
                if isinstance(us, dict) and isinstance(us.get("tutorialSeenVersion"), (int, float)):
                    return int(us["tutorialSeenVersion"])
        except (ValueError, TypeError):
            continue
    return None


class TestTier1F09Tutorial(E2ETestCase):
    """F-09: First-visit and replayable tutorial (T1-F09-01..05)."""

    def test_t1_f09_01_tutorial_auto_opens_once_on_first_visit(self) -> None:
        """T1-F09-01: First visit opens the introduction after guest entry."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_390)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = _wait_for_tutorial_dialog(page, timeout_ms=5000)
        txt = dlg.inner_text()
        self.assertRegex(
            txt,
            r"1\s*/\s*4",
            f"First visit must open the introduction. Dialog text: {txt[:300]!r}",
        )

    def test_t1_f09_02_tutorial_forward_and_backward_navigation(self) -> None:
        """T1-F09-02: Next and previous visit lessons in order within the four chapters."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_390)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = _wait_for_tutorial_dialog(page, timeout_ms=5000)
        self.assertRegex(dlg.inner_text(), r"1\s*/\s*4")

        toc = dlg.get_by_role("tablist", name="튜토리얼 목차")
        self.assertEqual(toc.get_by_role("tab").all_inner_texts(), ["소개", "홈", "지문", "유형연습"])
        next_btn = dlg.get_by_role("button", name="다음", exact=True)
        for chapter, lesson in (
            ("홈", None),
            ("지문", "지문 읽기"),
            ("지문", "표현"),
            ("지문", "체화"),
            ("유형연습", "무작위 배열"),
            ("유형연습", "제목·주장"),
            ("유형연습", "어휘 변형"),
        ):
            next_btn.click()
            self.assertEqual(toc.get_by_role("tab", name=chapter, exact=True).get_attribute("aria-selected"), "true")
            if lesson:
                subtopics = dlg.get_by_role("group", name=f"{chapter} 세부 목차")
                self.assertEqual(subtopics.get_by_role("button", name=lesson, exact=True).get_attribute("aria-current"), "true")

        prev_btn = dlg.get_by_role("button", name="이전", exact=True)
        subtopics = dlg.get_by_role("group", name="유형연습 세부 목차")
        for lesson in ("제목·주장", "무작위 배열"):
            prev_btn.click()
            self.assertEqual(subtopics.get_by_role("button", name=lesson, exact=True).get_attribute("aria-current"), "true")
        prev_btn.click()
        self.assertEqual(toc.get_by_role("tab", name="지문", exact=True).get_attribute("aria-selected"), "true")

    def test_t1_f09_03_completing_tutorial_persists_seen_version_across_reload(self) -> None:
        """T1-F09-03: Finishing the last lesson persists completion across reload."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = _wait_for_tutorial_dialog(page, timeout_ms=5000)
        dlg.get_by_role("tab", name="유형연습", exact=True).click()
        dlg.get_by_role("group", name="유형연습 세부 목차").get_by_role("button", name="어휘 변형").click()
        self.assertRegex(dlg.inner_text(), r"4\s*/\s*4")

        finish_btn = dlg.get_by_role("button", name=re.compile(r"시작하기|완료|마치기"))
        self.assertGreater(
            finish_btn.count(),
            0,
            f"The last lesson must show a finish button. Dialog text: {dlg.inner_text()[:250]!r}",
        )
        finish_btn.first.click()
        dlg.wait_for(state="hidden", timeout=4000)

        seen_ver = _extract_tutorial_seen_version(page)
        self.assertIsNotNone(
            seen_ver,
            "Completing TutorialModal must persist tutorialSeenVersion in localStorage.",
        )
        assert seen_ver is not None
        self.assertGreaterEqual(seen_ver, 1, f"Expected tutorialSeenVersion >= 1, got {seen_ver}.")

        # Reload and confirm tutorial does NOT auto-open
        page.reload(wait_until="domcontentloaded")
        page.locator("#root > *").first.wait_for(state="visible", timeout=15000)
        if page.get_by_role("navigation", name="주요 메뉴").count() == 0:
            enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        page.wait_for_timeout(1000)
        reopened = dismiss_tutorial_if_open(page, timeout_ms=500)
        self.assertFalse(
            reopened,
            "TutorialModal MUST NOT auto-open again after reload once tutorialSeenVersion >= 1 is persisted.",
        )

    def test_t1_f09_04_tutorial_replayable_from_header_help_button(self) -> None:
        """T1-F09-04: Clicking header '?' / tutorial button re-opens TutorialModal at Step 1."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=True)

        header = page.locator("header").first
        help_btn = header.get_by_role("button", name=re.compile(r"사용법|튜토리얼|도움말|가이드|\?"))
        self.assertGreater(
            help_btn.count(),
            0,
            "Top <header> must contain a '?' / tutorial replay button (F-09 replay requirement).",
        )
        help_btn.first.click()

        dlg = _wait_for_tutorial_dialog(page, timeout_ms=4000)
        self.assertRegex(
            dlg.inner_text(),
            r"1\s*/\s*4",
            f"Replaying from the header must open the introduction. Got: {dlg.inner_text()[:250]!r}",
        )

    def test_t1_f09_05_tutorial_uses_annotated_screenshots_without_duplicate_home_button(self) -> None:
        """T1-F09-05: Study lessons show screenshots and numbered instructions."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=True)

        help_button = page.get_by_role("button", name="튜토리얼 보기", exact=True)
        self.assertEqual(help_button.count(), 1)
        self.assertEqual(page.locator("main").get_by_role("button", name="사용법 보기").count(), 0)
        help_button.click()
        dlg = _wait_for_tutorial_dialog(page, timeout_ms=4000)
        lessons = ((1, 0), (2, 1), (3, 2), (3, 2), (3, 3), (4, 2), (4, 1), (4, 1))
        for index, (chapter, image_count) in enumerate(lessons, start=1):
            self.assertIn(f"{chapter} / 4", dlg.inner_text())
            images = dlg.get_by_role("img")
            self.assertEqual(images.count(), image_count)
            for image in images.all():
                image.evaluate("img => img.decode()")
                self.assertGreater(image.evaluate("img => img.naturalWidth"), 0)
            if image_count:
                self.assertGreaterEqual(dlg.locator(".tut-marker").count(), 2)
            dlg.get_by_role("button", name="시작하기" if index == len(lessons) else "다음", exact=True).click()


class TestTier1F10CobaltUXAndCLS(E2ETestCase):
    """F-10: Final Mobile-First Cobalt UI/UX & 0px CLS (T1-F10-01..05)."""

    def test_t1_f10_01_cobalt_theme_tokens_and_header_navigation_no_sidebar(self) -> None:
        """T1-F10-01: Cobalt palette, three study tabs, grouped utilities, and zero sidebar."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        assert_cobalt_theme(page, label="T1-F10-01-home")

        nav = page.get_by_role("navigation", name="주요 메뉴")
        nav.wait_for(state="visible", timeout=5000)
        nav_buttons = nav.get_by_role("button")
        labels = [nav_buttons.nth(i).inner_text().strip() for i in range(nav_buttons.count())]
        self.assertEqual(labels, ["홈", "지문", "유형연습"])

        utilities = page.get_by_role("group", name="빠른 도구")
        self.assertEqual(
            utilities.get_by_role("button").evaluate_all("buttons => buttons.map(button => button.getAttribute('aria-label'))"),
            ["다크 모드", "튜토리얼 보기", "알림"],
        )
        bell = utilities.get_by_role("button", name="알림", exact=True)
        self.assertEqual(bell.inner_text().strip(), "")
        self.assertEqual(bell.locator("svg").count(), 1)

        sidebar_count = page.locator("aside, [role='complementary'], .sidebar").count()
        self.assertEqual(
            sidebar_count,
            0,
            f"Layout must have zero sidebar elements (<aside>/complementary/.sidebar), found {sidebar_count}.",
        )

        bell.click()
        page.get_by_role("heading", name="이번 기말 전략", exact=True).wait_for()
        self.assertEqual(bell.get_attribute("aria-current"), "page")
        self.assertEqual(nav.locator('[aria-current="page"]').count(), 0)

    def test_t1_f10_02_mobile_two_column_reading_preserved_at_360px(self) -> None:
        """T1-F10-02: Mobile 2-column reading (.sheet.lr 1fr 1fr) preserved side-by-side at 360x740."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "지문").click()
        page.locator(".sheet").first.wait_for(state="visible", timeout=8000)

        assert_two_column_lr(page, label="T1-F10-02-360px")

        # Strict explicit check on .pair-cell.en & .pair-cell.ko geometry at 360px
        en_cell = page.locator(".sheet.lr .pair-cell.en").first
        ko_cell = page.locator(".sheet.lr .pair-cell.ko").first
        self.assertGreater(en_cell.count(), 0, "Expected .sheet.lr .pair-cell.en at 360x740.")
        self.assertGreater(ko_cell.count(), 0, "Expected .sheet.lr .pair-cell.ko at 360x740.")
        en_box = en_cell.bounding_box()
        ko_box = ko_cell.bounding_box()
        self.assertIsNotNone(en_box)
        self.assertIsNotNone(ko_box)
        assert en_box is not None and ko_box is not None
        self.assertLess(en_box["x"], ko_box["x"], f"EN cell must sit left of KO cell: en={en_box}, ko={ko_box}")
        self.assertLess(
            abs(en_box["y"] - ko_box["y"]),
            5.0,
            f"EN and KO cells must align horizontally on the same row: en={en_box}, ko={ko_box}",
        )
        self.assertGreater(en_box["width"], 130.0, f"EN column width must be > 130px at 360px: {en_box}")
        self.assertGreater(ko_box["width"], 130.0, f"KO column width must be > 130px at 360px: {ko_box}")

    def test_t1_f10_03_zero_horizontal_overflow_across_views_at_360_and_390(self) -> None:
        """T1-F10-03: Zero horizontal overflow at 360x740 and 390x844 across Home, Passage, and Practice."""
        for vp_name, vp in (("360x740", VIEWPORT_MOBILE_360), ("390x844", VIEWPORT_MOBILE_390)):
            page = self.new_page(viewport=vp)
            enter_app_as_guest(page, self.base_url)

            # Home
            assert_no_horizontal_overflow(page, label=f"{vp_name}-home")

            # Passage (Mock + Textbook)
            _nav_button(page, "지문").click()
            page.locator(".sheet").first.wait_for(state="visible", timeout=8000)
            assert_no_horizontal_overflow(page, label=f"{vp_name}-passage-mock")
            assert_dock_within_viewport(page, label=f"{vp_name}-passage-mock-dock")

            _source_tab(page, "교과서").click()
            page.wait_for_timeout(150)
            assert_no_horizontal_overflow(page, label=f"{vp_name}-passage-textbook")
            assert_dock_within_viewport(page, label=f"{vp_name}-passage-textbook-dock")

            # Practice (all 3 modes)
            _nav_button(page, "유형연습").click()
            page.get_by_role("tablist", name="유형 선택").wait_for(state="visible", timeout=8000)

            _practice_tab(page, re.compile(r"무작위\s*배열")).first.click()
            page.wait_for_timeout(150)
            assert_no_horizontal_overflow(page, label=f"{vp_name}-practice-arrange")

            title_tab = _practice_tab(page, re.compile(r"제목·주장|제목"))
            title_tab.first.click()
            page.wait_for_timeout(150)
            assert_no_horizontal_overflow(page, label=f"{vp_name}-practice-title")

            _practice_tab(page, re.compile(r"어휘\s*변형")).first.click()
            page.wait_for_timeout(150)
            assert_no_horizontal_overflow(page, label=f"{vp_name}-practice-vocab")

    def test_t1_f10_04_zero_native_select_elements_anywhere(self) -> None:
        """T1-F10-04: Zero native <select> elements across Home, Passage, Practice, VocabManagerModal & AccountSheet."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)
        assert_no_select_elements(page, label="home")

        # Passage (Mock & Textbook)
        _nav_button(page, "지문").click()
        page.locator(".sheet").first.wait_for(state="visible", timeout=8000)
        assert_no_select_elements(page, label="passage-mock")
        _source_tab(page, "교과서").click()
        page.wait_for_timeout(120)
        assert_no_select_elements(page, label="passage-textbook")

        # VocabManagerModal (all 3 tabs)
        dlg = open_vocab_modal(page)
        assert_no_select_elements(page, label="vocab-modal-active")
        for tab_pat, tab_label in ((r"휴지통", "trash"), (r"수준\s*테스트", "level-test")):
            tab = dlg.get_by_role("tab", name=re.compile(tab_pat)).or_(
                dlg.get_by_role("button", name=re.compile(tab_pat))
            )
            if tab.count() > 0:
                tab.first.click()
                page.wait_for_timeout(100)
                assert_no_select_elements(page, label=f"vocab-modal-{tab_label}")
        page.keyboard.press("Escape")
        dlg.wait_for(state="hidden", timeout=4000)

        # Practice (Mock & Textbook, all 3 modes)
        _nav_button(page, "유형연습").click()
        page.get_by_role("tablist", name="유형 선택").wait_for(state="visible", timeout=8000)
        for src in ("모의고사", "교과서"):
            _source_tab(page, src).click()
            page.wait_for_timeout(100)
            for pat, mode_label in (
                (r"무작위\s*배열", "arr"),
                (r"제목·주장|제목", "ttl"),
                (r"어휘\s*변형", "voc"),
            ):
                _practice_tab(page, re.compile(pat)).first.click()
                page.wait_for_timeout(100)
                assert_no_select_elements(page, label=f"practice-{src}-{mode_label}")

        # AccountSheet (when header trigger is present)
        header_acct = page.locator("header").first.get_by_role(
            "button", name=re.compile(r"계정|내\s*정보|프로필|관리자|게스트", re.I)
        )
        if header_acct.count() > 0 and header_acct.first.is_visible():
            acct = open_account_sheet(page)
            assert_no_select_elements(page, label="account-sheet")
            page.keyboard.press("Escape")
            acct.wait_for(state="hidden", timeout=4000)

    def test_t1_f10_05_zero_layout_shift_in_recall_mode_meaning_and_cloze(self) -> None:
        """T1-F10-05: 0px CLS (|Δy| <= 1px, CLS === 0) on 체화 '정답 보기' reveal in both 해석 and 빈칸."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "지문").click()
        page.locator(".sheet").first.wait_for(state="visible", timeout=8000)

        # Select 18번 (10 sentences) for deterministic multi-sentence sibling measurement
        pick = page.get_by_role("tablist", name="지문 선택")
        p18 = pick.get_by_role("tab", name="18번").or_(pick.get_by_role("button", name="18번"))
        if p18.count() > 0:
            p18.first.click()
            page.wait_for_timeout(150)

        # Enter 체화 mode
        dock = page.locator(".dock").first
        dock.get_by_role("button", name=re.compile(r"체화")).first.click()
        reveal_btn = page.get_by_role("button", name=re.compile(r"정답\s*보기"))
        reveal_btn.first.wait_for(state="visible", timeout=5000)

        # 1) Measure 해석 (meaning) mode reveal CLS
        metrics_meaning = measure_recall_cls(page, lambda: reveal_btn.first.click())
        self.assertGreaterEqual(
            metrics_meaning["sentence_count"],
            4.0,
            f"Expected >= 4 [data-sidx] sentences measured in recall mode, got {metrics_meaning}",
        )
        self.assertLessEqual(
            metrics_meaning["max_sentence_y_delta"],
            1.0,
            f"해석 체화 reveal shifted sibling sentences by {metrics_meaning['max_sentence_y_delta']:.2f}px (> 1px): "
            f"{metrics_meaning}",
        )
        self.assertLessEqual(
            metrics_meaning["sheet_height_delta"],
            1.0,
            f"해석 체화 reveal changed .sheet height by {metrics_meaning['sheet_height_delta']:.2f}px (> 1px): "
            f"{metrics_meaning}",
        )
        self.assertEqual(
            metrics_meaning["cls_without_recent_input"],
            0.0,
            f"해석 체화 reveal produced non-zero PerformanceObserver CLS: {metrics_meaning}",
        )

        # 2) Switch to 빈칸 (cloze) mode and measure reveal CLS
        dock.get_by_role("button", name="보통").click()
        cloze_tab = dock.get_by_role("tab", name="빈칸").or_(dock.get_by_role("button", name="빈칸"))
        if cloze_tab.count() > 0 and cloze_tab.first.is_visible():
            cloze_tab.first.click()
        else:
            mode_toggle = dock.get_by_role("button", name=re.compile(r"체화\s*모드\s*전환|해석|빈칸"))
            self.assertGreater(mode_toggle.count(), 0, "Recall mode toggle button (해석 <-> 빈칸) not found in dock.")
            mode_toggle.first.click()

        reveal_btn.first.wait_for(state="visible", timeout=5000)
        metrics_cloze = measure_recall_cls(page, lambda: reveal_btn.first.click())
        self.assertGreaterEqual(
            metrics_cloze["sentence_count"],
            4.0,
            f"Expected >= 4 [data-sidx] sentences measured in cloze recall mode, got {metrics_cloze}",
        )
        self.assertLessEqual(
            metrics_cloze["max_sentence_y_delta"],
            1.0,
            f"빈칸 체화 reveal shifted sibling sentences by {metrics_cloze['max_sentence_y_delta']:.2f}px (> 1px): "
            f"{metrics_cloze}",
        )
        self.assertLessEqual(
            metrics_cloze["sheet_height_delta"],
            1.0,
            f"빈칸 체화 reveal changed .sheet height by {metrics_cloze['sheet_height_delta']:.2f}px (> 1px): "
            f"{metrics_cloze}",
        )
        self.assertEqual(
            metrics_cloze["cls_without_recent_input"],
            0.0,
            f"빈칸 체화 reveal produced non-zero PerformanceObserver CLS: {metrics_cloze}",
        )


class TestTier1F11ReleaseReadiness(E2ETestCase):
    """F-11: Lint, Build, SPA/Worker Asset Serving, Clean Console & Worker Test Suite (T1-F11-01..05)."""

    def test_t1_f11_01_npm_run_lint_exits_zero(self) -> None:
        """T1-F11-01: npm run lint (tsc -b --pretty false) exits 0 with zero TypeScript errors."""
        res = self.node_runner().run_cmd(["npm", "run", "lint"], timeout=120.0)
        self.assertEqual(
            res.returncode,
            0,
            f"npm run lint failed (rc={res.returncode}).\n--- stdout ---\n{res.stdout[-1500:]}\n--- stderr ---\n{res.stderr[-1500:]}",
        )

    def test_t1_f11_02_npm_run_build_produces_clean_dist_bundle(self) -> None:
        """T1-F11-02: npm run build exits 0 and emits dist/index.html + JS and CSS assets."""
        # Keep the running Wrangler server's original asset directory intact.
        with tempfile.TemporaryDirectory(prefix="readon-release-check-") as output_dir:
            res = self.node_runner().run_cmd(
                ["npm", "run", "build", "--", "--outDir", output_dir], timeout=180.0
            )
            self.assertEqual(
                res.returncode,
                0,
                f"npm run build failed (rc={res.returncode}).\n--- stdout ---\n{res.stdout[-1500:]}\n--- stderr ---\n{res.stderr[-1500:]}",
            )
            dist_dir = Path(output_dir)
            self.assertTrue((dist_dir / "index.html").is_file(), "index.html missing after npm run build.")
            self.assertTrue(list((dist_dir / "assets").glob("*.js")), "Compiled JS bundle is missing.")
            self.assertTrue(list((dist_dir / "assets").glob("*.css")), "Compiled CSS bundle is missing.")

    def test_t1_f11_03_spa_fallback_and_worker_api_routing(self) -> None:
        """T1-F11-03: GET / -> 200 HTML, GET /nonexistent-spa-route -> 200 HTML, GET /api/unknown -> 404 JSON."""
        self.require_api()
        client = self.new_api_client()

        root = client.get("/")
        self.assertEqual(root.status, 200, f"GET / expected 200, got {root.status}")
        self.assertIn("text/html", root.content_type.lower())
        self.assertIn('<div id="root">', root.text)

        spa_route = client.get("/nonexistent-spa-route")
        self.assertEqual(
            spa_route.status,
            200,
            f"Unknown SPA route must fall back to index.html (200), got {spa_route.status}",
        )
        self.assertIn("text/html", spa_route.content_type.lower())
        self.assertIn('<div id="root">', spa_route.text)

        api_404 = client.get("/api/unknown")
        self.assertEqual(
            api_404.status,
            404,
            f"Unknown /api/* route must return 404 (not SPA HTML fallback), got {api_404.status} ({api_404.content_type})",
        )
        self.assertTrue(
            api_404.content_type.lower().startswith("application/json"),
            f"GET /api/unknown must return application/json, got {api_404.content_type!r}",
        )
        self.assertIsInstance(api_404.json_data, dict)
        self.assertIsInstance(api_404.json_data.get("error"), dict)
        self.assertTrue(api_404.json_data["error"].get("code"))
        self.assertTrue(api_404.json_data["error"].get("message"))

    def test_t1_f11_04_zero_console_errors_or_failed_assets_on_load(self) -> None:
        """T1-F11-04: Visiting '/' produces 0 pageerrors, 0 console.errors, 0 5xx, and 0 failed static assets."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)
        page.wait_for_timeout(400)

        diag = self.page_diagnostics(page)
        self.assertIsNotNone(diag)
        assert diag is not None
        self.assertEqual(diag.pageerrors, [], f"Unexpected pageerrors on load: {diag.pageerrors}")
        self.assertEqual(diag.console_errors, [], f"Unexpected console.errors on load: {diag.console_errors}")
        self.assertEqual(diag.server_5xx, [], f"Unexpected 5xx responses on load: {diag.server_5xx}")
        self.assertEqual(diag.failed_assets, [], f"Unexpected failed static assets on load: {diag.failed_assets}")

    def test_t1_f11_05_worker_unit_integration_tests_pass(self) -> None:
        """T1-F11-05: Worker unit/integration suite (tests/worker-api.test.mts) exits 0 with 100% pass."""
        test_file = REPO_ROOT / "tests" / "worker-api.test.mts"
        self.assertTrue(
            test_file.is_file(),
            f"Worker test suite not found at {test_file} (F-08/F-11 requirement).",
        )
        res = self.node_runner().run_cmd(
            ["node", "--experimental-strip-types", "--test", "tests/worker-api.test.mts"],
            timeout=120.0,
        )
        self.assertEqual(
            res.returncode,
            0,
            f"tests/worker-api.test.mts failed (rc={res.returncode}).\n"
            f"--- stdout ---\n{res.stdout[-2000:]}\n--- stderr ---\n{res.stderr[-1500:]}",
        )
