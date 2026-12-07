"""Tier 2 E2E Boundary, Corner & Negative Tests — Features F-09, F-10, F-11 (22 tests).

Covers:
- T2-F09-01..06: Tutorial persistence, bounds, replay, rapid clicks, and contextual help
- T2-F10-01..11: Mobile layout, passage switching, reader preferences, audio, and inline meanings
- T2-F11-01..05: Unknown /api/* JSON 404, wrong HTTP method 405/404, corrupt localStorage resilience, dist zero Supabase strings, 5-way concurrent PUT /api/sync
"""

from __future__ import annotations

import concurrent.futures
import json
import re
from pathlib import Path
from typing import Any

from playwright.sync_api import Locator, Page

from tests.e2e import REPO_ROOT
from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    VIEWPORT_MOBILE_360,
    VIEWPORT_MOBILE_390,
    ApiClient,
    assert_dock_within_viewport,
    assert_min_tap_targets,
    assert_no_horizontal_overflow,
    assert_no_select_elements,
    assert_two_column_lr,
    ensure_dist_built,
    enter_app_as_guest,
    goto_app,
)

_TUTORIAL_DIALOG_NAME = "read:on 사용 가이드"
_RE_TUTORIAL_TRIGGER = re.compile(r"튜토리얼|사용법|도움말|가이드|\?", re.I)
_RE_TUTORIAL_SKIP = re.compile(r"건너뛰기|닫기|나중에", re.I)
_RE_TUTORIAL_NEXT = re.compile(r"^다음$|다음\s*단계", re.I)
_RE_TUTORIAL_PREV = re.compile(r"^이전$|이전\s*단계", re.I)
_RE_TUTORIAL_FINISH = re.compile(r"시작하기|완료|학습\s*시작", re.I)


def _wait_for_tutorial_dialog(page: Page, timeout_ms: int = 5000) -> Locator:
    """Strictly wait for TutorialModal dialog to become visible."""
    dialog = page.get_by_role("dialog", name=_TUTORIAL_DIALOG_NAME, exact=True)
    dialog.wait_for(state="visible", timeout=timeout_ms)
    return dialog


def _is_tutorial_dialog_visible(page: Page) -> bool:
    return page.get_by_role("dialog", name=_TUTORIAL_DIALOG_NAME, exact=True).is_visible()


def _click_header_tutorial_replay(page: Page) -> None:
    header = page.locator("header").first
    btn = header.get_by_role("button", name=_RE_TUTORIAL_TRIGGER)
    if btn.count() == 0 or not btn.first.is_visible():
        raise AssertionError(
            "F-09 requirement not met: Header tutorial replay button ('?' / '사용법' / '튜토리얼') not found in <header>."
        )
    btn.first.click()


def _open_nav_tab(page: Page, tab_name: str) -> None:
    page.get_by_role("navigation", name="주요 메뉴").get_by_role("button", name=tab_name, exact=True).click()


def _select_source_tab(page: Page, source_name: str) -> None:
    page.get_by_role("tablist", name="출처 선택").get_by_role("tab", name=source_name, exact=True).click()


# ---------------------------------------------------------------------------
# Feature F-09 Boundary & Negative Tests (T2-F09-01..05)
# ---------------------------------------------------------------------------


class TestT2F09TutorialBoundary(E2ETestCase):
    """T2-F09-01..05: Tutorial boundary, dismissal persistence, AuthScreen isolation, replay, rapid-click safety."""

    def test_t2_f09_01_skip_tutorial_step1_persists_no_nag_on_reload(self) -> None:
        """T2-F09-01: Skipping tutorial on Step 1 persists tutorialSeenVersion and does NOT reopen after reload."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = _wait_for_tutorial_dialog(page)
        self.assertRegex(dlg.inner_text(), r"1\s*/\s*9", "Tutorial must open at Step 1 / 9.")

        skip_btn = dlg.get_by_role("button", name=_RE_TUTORIAL_SKIP)
        if skip_btn.count() > 0 and skip_btn.first.is_visible():
            skip_btn.first.click()
        else:
            page.keyboard.press("Escape")
        dlg.wait_for(state="hidden", timeout=4000)

        # Verify tutorialSeenVersion persisted in localStorage
        has_seen_persisted = bool(
            page.evaluate(
                r"""() => {
                    for (let i = 0; i < localStorage.length; i++) {
                        const k = localStorage.key(i) || '';
                        const v = localStorage.getItem(k) || '';
                        if (/tutorial/i.test(k) && v && v !== '0' && v !== 'false') return true;
                        if (/user-?state|sync/i.test(k) && /tutorialSeenVersion["']?\s*:\s*[1-9]/.test(v)) return true;
                    }
                    return false;
                }"""
            )
        )
        self.assertTrue(
            has_seen_persisted,
            "Skipping tutorial on Step 1 must persist tutorialSeenVersion >= 1 in localStorage.",
        )

        # Reload page and verify tutorial does NOT auto-open again
        page.reload(wait_until="domcontentloaded")
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)
        page.wait_for_timeout(1200)
        self.assertFalse(
            _is_tutorial_dialog_visible(page),
            "Tutorial re-opened after reload despite being skipped on Step 1!",
        )

    def test_t2_f09_02_tutorial_step1_prev_disabled_and_last_step_completes(self) -> None:
        """T2-F09-02: Step 1 disables/hides '이전'; Step 9 replaces '다음' with completion CTA and closes cleanly."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = _wait_for_tutorial_dialog(page)
        self.assertRegex(dlg.inner_text(), r"1\s*/\s*9")

        # On Step 1: '이전' must be absent/hidden OR disabled
        prev_btn = dlg.get_by_role("button", name=_RE_TUTORIAL_PREV)
        if prev_btn.count() > 0 and prev_btn.first.is_visible():
            self.assertTrue(
                prev_btn.first.is_disabled(),
                "On Tutorial Step 1, visible '이전' button must be disabled.",
            )

        # Advance 8 times from Step 1 -> Step 9
        for expected_step in range(2, 10):
            next_btn = dlg.get_by_role("button", name=_RE_TUTORIAL_NEXT)
            self.assertGreater(
                next_btn.count(),
                0,
                f"Expected '다음' button on Step {expected_step - 1} of 9.",
            )
            next_btn.first.click()
            self.assertRegex(
                dlg.inner_text(),
                rf"{expected_step}\s*/\s*9",
                f"Expected step indicator '{expected_step} / 9' after clicking '다음'.",
            )

        # On Step 9: '다음' must be absent/hidden and finish CTA must complete & close dialog
        next_on_last = dlg.get_by_role("button", name=_RE_TUTORIAL_NEXT)
        if next_on_last.count() > 0:
            self.assertFalse(
                next_on_last.first.is_visible(),
                "On Step 9 of 9, '다음' must be replaced by completion CTA (not overflow to Step 10).",
            )
        finish_btn = dlg.get_by_role("button", name=_RE_TUTORIAL_FINISH)
        self.assertGreater(
            finish_btn.count(),
            0,
            "On Step 9 of 9, completion button ('시작하기'/'완료') must be visible.",
        )
        finish_btn.first.click()
        dlg.wait_for(state="hidden", timeout=4000)

    def test_t2_f09_03_tutorial_does_not_obscure_unauthenticated_auth_screen(self) -> None:
        """T2-F09-03: Fresh unauthenticated load shows AuthScreen unobstructed; tutorial appears only after entering app."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        goto_app(page, self.base_url, "/")

        # Wait for AuthScreen password input (F-08 + F-09 requirement)
        pw_input = page.locator('input[type="password"]').first
        try:
            pw_input.wait_for(state="visible", timeout=6000)
        except Exception as exc:
            raise AssertionError(
                "F-08/F-09 requirement not met: AuthScreen (password input) did not render on fresh unauthenticated load."
            ) from exc

        page.wait_for_timeout(800)
        self.assertFalse(
            _is_tutorial_dialog_visible(page),
            "TutorialModal must NOT appear on top of unauthenticated AuthScreen blocking login/register.",
        )

        # Enter via Guest button -> tutorial MUST auto-open after entering app
        guest_btn = page.get_by_role("button", name=re.compile(r"게스트|체험|둘러보기|로그인\s*없이|비회원", re.I))
        self.assertGreater(guest_btn.count(), 0, "Guest entry button must be visible on AuthScreen.")
        guest_btn.first.click()
        page.locator('header nav[aria-label="주요 메뉴"]').wait_for(state="visible", timeout=8000)

        dlg = _wait_for_tutorial_dialog(page, timeout_ms=5000)
        self.assertTrue(dlg.is_visible(), "TutorialModal must auto-open once user enters the app from AuthScreen.")

    def test_t2_f09_04_replay_tutorial_preserves_active_page_and_passage(self) -> None:
        """T2-F09-04: Replaying tutorial from Passage 24번 and closing returns to Passage 24번 intact."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=True)

        _open_nav_tab(page, "지문")
        _select_source_tab(page, "모의고사")
        page.get_by_role("tablist", name="지문 선택").get_by_role("tab", name="24번", exact=True).click()
        self.assertIn("Attention Literacy", page.locator(".phead").inner_text())

        # Replay tutorial from header '?' button
        _click_header_tutorial_replay(page)
        dlg = _wait_for_tutorial_dialog(page, timeout_ms=5000)
        self.assertRegex(dlg.inner_text(), r"1\s*/\s*9", "Replayed tutorial must start at Step 1 / 9.")

        # Close tutorial
        close_btn = dlg.get_by_role("button", name=_RE_TUTORIAL_SKIP)
        if close_btn.count() > 0 and close_btn.first.is_visible():
            close_btn.first.click()
        else:
            page.keyboard.press("Escape")
        dlg.wait_for(state="hidden", timeout=4000)

        # Verify Passage 24번 is still active and undisturbed
        self.assertIn(
            "Attention Literacy",
            page.locator(".phead").inner_text(),
            "Closing replayed tutorial must preserve active Passage 24번.",
        )
        tab_24 = page.get_by_role("tablist", name="지문 선택").get_by_role("tab", name="24번", exact=True)
        self.assertEqual(tab_24.get_attribute("aria-selected"), "true")

    def test_t2_f09_05_tutorial_rapid_clicks_stay_bounded_1_to_9(self) -> None:
        """T2-F09-05: Rapidly clicking Next/Finish 10 times stays within [1..9] and closes cleanly with 0 errors."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = _wait_for_tutorial_dialog(page)
        for _ in range(10):
            if not dlg.is_visible():
                break
            txt = dlg.inner_text()
            self.assertNotRegex(
                txt,
                r"(?:0|10|11)\s*/\s*9|NaN|undefined",
                f"Invalid tutorial step indicator encountered during rapid clicking: {txt!r}",
            )
            action = dlg.get_by_role("button", name=_RE_TUTORIAL_NEXT).or_(
                dlg.get_by_role("button", name=_RE_TUTORIAL_FINISH)
            )
            if action.count() > 0 and action.first.is_visible():
                action.first.click()
            else:
                break

        dlg.wait_for(state="hidden", timeout=4000)

    def test_t2_f09_06_contextual_help_opens_the_matching_guide_chapter(self) -> None:
        """Screen help reuses the global guide and leaves the active study screen in place."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=True)
        _click_header_tutorial_replay(page)
        dlg = _wait_for_tutorial_dialog(page)
        for tab, text, images in (
            ('체화', '헷갈린 표현은 더 일찍', 3),
            ('무작위 배열', '복습으로 다시 나올 수 있어요', 2),
        ):
            dlg.get_by_role('tab', name=tab, exact=True).click()
            self.assertIn(text, dlg.inner_text())
            self.assertEqual(dlg.get_by_role('img').count(), images)
        dlg.get_by_role('button', name='튜토리얼 닫기', exact=True).click()

        _open_nav_tab(page, '지문')
        page.get_by_role('button', name='지문 사용법', exact=True).click()
        dlg.get_by_role('heading', name='지문의 전체 뜻부터 잡아요').wait_for()
        self.assertIn('전체 듣기로 열린 지문을 처음부터', dlg.inner_text())
        self.assertIn('별 버튼의 AI 질문', dlg.inner_text())
        self.assertIn('원문 근거로 이동', dlg.inner_text())
        dlg.get_by_role('button', name='튜토리얼 닫기', exact=True).click()

        dock = page.locator('.dock')
        dock.get_by_role('button', name='체화', exact=True).click()
        page.get_by_role('button', name='체화 사용법', exact=True).press('Space')
        dlg.get_by_role('heading', name='뜻과 빈칸을 떠올려 본 뒤 평가해요').wait_for()
        dlg.get_by_role('button', name='튜토리얼 닫기', exact=True).click()
        self.assertTrue(dock.get_by_role('button', name='정답 보기', exact=True).is_visible())

        _open_nav_tab(page, '유형연습')
        for button, heading in (
            ('무작위 배열', '흐름을 떠올리며 문장을 배치해요'),
            ('제목·주장', '비슷한 선택지에서 글의 핵심을 골라요'),
            ('어휘 변형', '문맥에 어긋나는 표현만 골라요'),
        ):
            page.get_by_role('tablist', name='유형 선택').get_by_role('button', name=button, exact=True).click()
            page.locator('main button.screen-help').click()
            dlg.get_by_role('heading', name=heading, exact=True).wait_for()
            dlg.get_by_role('button', name='튜토리얼 닫기', exact=True).click()

    def test_t2_f09_08_strategy_reminder_and_guide_link(self) -> None:
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, show_exam_strategy=True)
        page.clock.install()
        enter_app_as_guest(page, self.base_url)
        reminder = page.get_by_role('dialog', name='이번 기말 전략을 확인하세요')
        reminder.get_by_role('button', name='바로 보러가기').click()
        page.get_by_role('heading', name='이번 기말 전략', exact=True).wait_for()
        strategy = page.locator('main')
        self.assertIn('고2 기출 4회', strategy.inner_text())
        self.assertRegex(strategy.inner_text(), r'한 시험 평균\s+20\.3\s*문항')
        self.assertIn('9.5문항', strategy.inner_text())
        self.assertIn('태블릿 화면을 권장', strategy.inner_text())
        assert_no_horizontal_overflow(page)

        page.reload()
        reminder.get_by_role('button', name='오늘 확인하지 않기').click()
        page.reload()
        page.get_by_role('navigation', name='주요 메뉴').get_by_role('button', name='홈', exact=True).wait_for()
        self.assertFalse(reminder.is_visible())

        _click_header_tutorial_replay(page)
        guide = _wait_for_tutorial_dialog(page)
        guide.get_by_role('tab', name='기말 전략', exact=True).click()
        guide.get_by_role('button', name='이번 기말 전략 바로 보기', exact=True).click()
        page.get_by_role('heading', name='이번 기말 전략', exact=True).wait_for()

        page.clock.fast_forward(24 * 60 * 60 * 1000)
        page.reload()
        reminder.wait_for()

    def test_t2_f09_07_repeat_reasons_match_learning_and_practice(self) -> None:
        """The reason follows rated items back into the queue and distinguishes manual retries."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        page.clock.install()
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')
        dock = page.locator('.dock')
        dock.get_by_role('button', name='체화', exact=True).click()
        recall_note = page.locator('.recall-review-note')
        self.assertIn('새 표현', recall_note.inner_text())
        dock.get_by_role('button', name='정답 보기', exact=True).click()
        dock.get_by_role('button', name=re.compile(r'^다시')).click()
        page.clock.fast_forward('30:00')
        dock.get_by_role('button', name='체화 끝내기', exact=True).click()
        dock.get_by_role('button', name='체화', exact=True).click()
        self.assertIn('복습 차례', recall_note.inner_text())

        _open_nav_tab(page, '유형연습')
        types = page.get_by_role('tablist', name='유형 선택')
        note = page.locator('.practice-review-note')
        self.assertIn('새 지문', note.inner_text())
        scope = page.get_by_role('tablist', name='모의고사 지문 선택')
        scope.get_by_role('tab', name='20번', exact=True).click()
        self.assertIn('선택한 범위', note.inner_text())
        for option in page.locator('.arr-pool .opt').all():
            option.click()
        page.get_by_role('button', name='채점하기', exact=True).click()
        self.assertIn('선택한 범위', note.inner_text())
        page.clock.fast_forward('30:00')
        scope.get_by_role('tab', name='전체', exact=True).click()
        self.assertIn('복습 차례', note.inner_text())
        self.assertIn('20번', page.locator('#practice-question').inner_text())

        types.get_by_role('button', name='제목·주장', exact=True).click()
        self.assertIn('새 지문', note.inner_text())
        page.locator('#practice-choices .opt').first.click()
        page.clock.fast_forward('30:00')
        types.get_by_role('button', name='제목·주장', exact=True).click()
        self.assertIn('복습 차례', note.inner_text())

        types.get_by_role('button', name='어휘 변형', exact=True).click()
        self.assertIn('새 지문', note.inner_text())
        page.get_by_role('button', name='모두 맞음으로 채점', exact=True).click()
        page.get_by_role('button', name='같은 지문 새 변형', exact=True).click()
        self.assertIn('새 변형', note.inner_text())
        assert_no_horizontal_overflow(page)


# ---------------------------------------------------------------------------
# Feature F-10 Boundary & Negative Tests (T2-F10-01..11)
# ---------------------------------------------------------------------------


class TestT2F10MobileUxBoundary(E2ETestCase):
    """T2-F10-01..11: Mobile layout, passage selection, and reading tools."""

    def test_t2_f10_01_mobile_360_dock_fits_completely_without_clipping(self) -> None:
        """T2-F10-01: At 360x740, .dock fits inside [0..360] in reading, recall pre-reveal, and recall 4-rating states."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "지문")
        assert_no_horizontal_overflow(page, "360 passage reading")
        assert_dock_within_viewport(page, "360 reading dock")

        # Enter 체화 mode (pre-reveal)
        page.locator(".dock").get_by_role("button", name="체화", exact=True).click()
        page.locator(".dock").get_by_role("button", name=re.compile(r"정답\s*보기")).wait_for(
            state="visible", timeout=4000
        )
        assert_no_horizontal_overflow(page, "360 recall pre-reveal")
        assert_dock_within_viewport(page, "360 recall pre-reveal dock")

        # Reveal -> 4 rating buttons (다시/어려움/보통/쉬움)
        page.locator(".dock").get_by_role("button", name=re.compile(r"정답\s*보기")).click()
        page.locator(".dock").get_by_role("button", name=re.compile(r"보통")).wait_for(state="visible", timeout=4000)
        assert_no_horizontal_overflow(page, "360 recall rating")
        assert_dock_within_viewport(page, "360 recall rating dock")

    def test_t2_f10_02_mobile_360_header_fits_without_wrapping_or_clipping(self) -> None:
        """T2-F10-02: At 360x740, header logo, 3 tabs, '?' tutorial button, and Account button fit within 360px without overlap."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        assert_no_horizontal_overflow(page, "360 header")

        # Verify all expected header controls exist: logo, 3 nav tabs, tutorial '?', account button
        header = page.locator("header").first
        self.assertGreater(header.get_by_role("button", name=_RE_TUTORIAL_TRIGGER).count(), 0,
                           "F-09/F-10: Header must include tutorial '?' button at 360px.")
        account_trigger = header.get_by_role("button", name=re.compile(r"계정|내\s*정보|프로필|관리자|게스트|로그인", re.I))
        self.assertGreater(account_trigger.count(), 0,
                           "F-08/F-10: Header must include Account/Profile trigger button at 360px.")

        geom = page.evaluate(
            """() => {
                const header = document.querySelector('header');
                if (!header) return null;
                const hr = header.getBoundingClientRect();
                const vw = window.innerWidth;
                const buttons = [];
                for (const btn of header.querySelectorAll('button')) {
                    const st = getComputedStyle(btn);
                    if (st.display === 'none' || st.visibility === 'hidden') continue;
                    const r = btn.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) continue;
                    buttons.push({
                        label: (btn.innerText || btn.getAttribute('aria-label') || '').trim(),
                        left: r.left,
                        right: r.right,
                        top: r.top,
                        bottom: r.bottom,
                        width: r.width,
                        height: r.height,
                    });
                }
                const overlaps = [];
                for (let i = 0; i < buttons.length; i++) {
                    for (let j = i + 1; j < buttons.length; j++) {
                        const a = buttons[i];
                        const b = buttons[j];
                        const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                        const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                        if (xOverlap > 2 && yOverlap > 2) {
                            overlaps.push([a.label, b.label]);
                        }
                    }
                }
                return {
                    vw,
                    headerScrollW: header.scrollWidth,
                    headerRight: hr.right,
                    headerHeight: hr.height,
                    buttons,
                    overlaps,
                };
            }"""
        )
        self.assertIsNotNone(geom)
        self.assertLessEqual(
            geom["headerScrollW"],
            geom["vw"] + 1,
            f"Header scrollWidth ({geom['headerScrollW']}px) exceeds 360px viewport.",
        )
        self.assertGreaterEqual(len(geom["buttons"]), 6, f"Expected >=6 visible header buttons (logo+3 nav+?+account), got {geom['buttons']}")
        for btn in geom["buttons"]:
            self.assertGreaterEqual(btn["left"], -1, f"Header button {btn['label']!r} clips left: {btn}")
            self.assertLessEqual(btn["right"], geom["vw"] + 1, f"Header button {btn['label']!r} clips right of 360px: {btn}")
        self.assertEqual(geom["overlaps"], [], f"Header buttons overlap at 360px: {geom['overlaps']}")

    def test_t2_f10_03_long_textbook_27_sentence_arrange_usable_on_360(self) -> None:
        """T2-F10-03: 27-sentence '2과 · Classifying Galaxies' arrange collapses empty slots on 360x740 with 0 overflow."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "교과서")
        prac_tabs = page.get_by_role("tablist", name="유형 선택")
        prac_tabs.get_by_role("button", name="무작위 배열").or_(
            prac_tabs.get_by_role("tab", name="무작위 배열")
        ).first.click()

        sec_pick = page.get_by_role("tablist", name=re.compile(r"소제목"))
        sec_pick.get_by_role("tab", name=re.compile(r"Classifying\s*Galaxies")).first.click()

        assert_no_select_elements(page, "360 27-sent arrange")
        assert_no_horizontal_overflow(page, "360 27-sent arrange")

        pool_opts = page.locator(".opt-list button.opt")
        self.assertEqual(pool_opts.count(), 27, "2과 · Classifying Galaxies must render 27 sentence options.")

        # F-10 ergonomics: empty slots must be collapsed so first option card isn't pushed below a 1,600px empty-slot wall
        first_opt_doc_top = float(
            page.evaluate(
                """() => {
                    const el = document.querySelector('.opt-list .opt');
                    if (!el) return -1;
                    return el.getBoundingClientRect().top + window.scrollY;
                }"""
            )
        )
        self.assertGreater(first_opt_doc_top, 0)
        self.assertLess(
            first_opt_doc_top,
            740 * 1.5,
            f"F-10 ergonomics violated on 27-sentence 'Classifying Galaxies' at 360x740: "
            f"first option card is at y={first_opt_doc_top:.0f}px (>= {740 * 1.5:.0f}px) due to uncollapsed empty slots!",
        )

        # Picking an option still works cleanly with 0 overflow
        pool_opts.first.click()
        self.assertIn("1/27문장", page.locator(".qmeta").inner_text())
        assert_no_horizontal_overflow(page, "360 27-sent arrange after pick")

    def test_t2_f10_classroom_expression_and_shared_arrange_review(self) -> None:
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')
        page.get_by_role('tablist', name='지문 선택').get_by_role('tab', name='21번', exact=True).tap()
        page.get_by_role('button', name=re.compile(r'어휘 목록')).tap()
        dialog = page.get_by_role('dialog', name='체화 어휘 관리')
        dialog.get_by_text('sub-groups', exact=True).wait_for()
        dialog.get_by_role('button', name='닫기', exact=True).tap()
        page.get_by_role('button', name='표현 표시', exact=True).tap()
        page.get_by_role('button', name='sub-groups, 한글 뜻 보기', exact=True).tap()
        page.get_by_role('button', name='소그룹, 영어로 돌아가기', exact=True).wait_for()

        _open_nav_tab(page, '유형연습')
        page.get_by_role('tablist', name='유형 선택').get_by_text('무작위 배열', exact=True).tap()
        page.get_by_role('tab', name='21번', exact=True).tap()
        first_mode = page.get_by_role('button', name='첫 문장 고정', exact=True)
        pool = page.locator('.arr-pool button.opt')
        complete_count = pool.count()
        self.assertGreater(complete_count, 1)
        self.assertEqual(first_mode.get_attribute('aria-pressed'), 'false')
        first_mode.tap()
        fixed = page.locator('.arr-first-fixed')
        fixed.wait_for()
        self.assertEqual(pool.count(), complete_count - 1)
        pool.first.tap()
        self.assertTrue(first_mode.is_disabled())
        self.assertEqual(page.locator('.arr-rows .slot b').first.inner_text(), '2')
        page.get_by_role('button', name='마지막 취소').tap()
        self.assertEqual(page.locator('.arr-rows .slot').count(), 0)
        fixed.wait_for()
        assert_no_horizontal_overflow(page)

        def grade() -> dict:
            for option in pool.all():
                option.tap()
            page.get_by_role('button', name='채점하기', exact=True).tap()
            return page.evaluate("JSON.parse(localStorage.getItem('readon-fsrs:arrange:local')).cards")

        with_hint = grade()
        page.get_by_role('button', name='다시 섞어 풀기', exact=True).tap()
        first_mode.tap()
        self.assertEqual(pool.count(), complete_count)
        self.assertEqual(fixed.count(), 0)
        without_hint = grade()
        self.assertEqual(list(with_hint), ['mock-2026-09-21'])
        self.assertEqual(list(without_hint), list(with_hint))
        self.assertGreater(without_hint['mock-2026-09-21']['reps'], with_hint['mock-2026-09-21']['reps'])

    def test_t2_f10_06_passage_selection_preserves_visible_tab_positions(self) -> None:
        """Selecting a visible tab keeps the strip still and a clipped tab moves only into view."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, "지문")
        picker = page.get_by_role("tablist", name="지문 선택")

        for number in ("20번", "21번", "22번"):
            picker.get_by_role("tab", name=number, exact=True).tap()
            self.assertEqual(picker.evaluate("strip => strip.scrollLeft"), 0)

        tab = picker.get_by_role("tab", name="27번", exact=True)
        before = tab.evaluate("""button => {
            const strip = button.parentElement;
            strip.scrollLeft += button.getBoundingClientRect().right - strip.getBoundingClientRect().right - 18;
            return strip.scrollLeft;
        }""")
        clipped = tab.evaluate("""button =>
            button.getBoundingClientRect().right - button.parentElement.getBoundingClientRect().right
        """)
        self.assertGreater(clipped, 0)
        tab.evaluate("button => button.click()")
        self.assertEqual(tab.get_attribute("aria-selected"), "true")
        self.assertAlmostEqual(picker.evaluate("strip => strip.scrollLeft"), before + clipped, delta=1)

    def test_t2_f10_07_color_theme_and_dark_mobile_dock(self) -> None:
        """Dark theme actions stay legible, the dock stays black, and theme choice survives reloads."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True, color_scheme="dark")
        enter_app_as_guest(page, self.base_url)
        root = page.locator("html")
        toggle = page.get_by_role("button", name="다크 모드", exact=True)
        self.assertEqual(root.get_attribute("data-theme"), "dark")
        self.assertEqual(toggle.get_attribute("aria-pressed"), "true")
        dark_bg = root.evaluate("node => getComputedStyle(node).backgroundColor")
        for name in ("복습 시작", "이어 읽기"):
            contrast = page.get_by_role("button", name=name, exact=True).evaluate(r"""node => {
                const style = getComputedStyle(node);
                const luminance = color => {
                    const channels = color.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(value => {
                        const component = Number(value) / 255;
                        return component <= 0.04045
                            ? component / 12.92
                            : ((component + 0.055) / 1.055) ** 2.4;
                    });
                    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
                };
                const text = luminance(style.color);
                const fill = luminance(style.backgroundColor);
                return (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05);
            }""")
            self.assertGreaterEqual(contrast, 4.5, f"{name} text contrast in dark mode")

        _open_nav_tab(page, "지문")
        dock = page.locator(".dock")
        self.assertEqual(dock.evaluate("node => getComputedStyle(node).backgroundColor"), "rgb(11, 12, 14)")
        assert_dock_within_viewport(page, "360 dark theme dock")

        toggle.tap()
        self.assertNotEqual(root.evaluate("node => getComputedStyle(node).backgroundColor"), dark_bg)
        self.assertEqual(dock.evaluate("node => getComputedStyle(node).backgroundColor"), "rgb(11, 12, 14)")
        page.reload(wait_until="domcontentloaded")
        toggle.wait_for(state="visible")
        self.assertEqual(root.get_attribute("data-theme"), "light")
        self.assertEqual(toggle.get_attribute("aria-pressed"), "false")

    def test_t2_f10_08_expression_marks_follow_active_list_only_in_reader(self) -> None:
        """Both reading layouts mark the active list and the drill hides those marks."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, "지문")

        listing = page.get_by_role("button", name=re.compile(r"어휘 목록"))
        listing.tap()
        dialog = page.get_by_role("dialog", name="체화 어휘 관리")
        entries = dialog.locator(".mitem-phrase").evaluate_all("""items => items.map(item => [
            Number(item.querySelector('.mitem-s').textContent.slice(1)) - 1,
            item.querySelector('strong').textContent,
        ])""")
        self.assertGreater(len(entries), 1)
        dialog.get_by_role("button", name="닫기", exact=True).tap()

        toggle = page.get_by_role("button", name="표현 표시", exact=True)
        all_marks = page.locator(".sheet .study-underline")
        before = page.locator(".sheet [data-sidx]").all_text_contents()
        self.assertEqual(all_marks.count(), 0)
        toggle.tap()
        self.assertEqual(page.locator(".sheet [data-sidx]").all_text_contents(), before)

        def check_active_marks() -> None:
            for index, phrase in entries:
                marks = page.locator(f'.sheet [data-sidx="{index}"] .study-underline').all_text_contents()
                self.assertTrue(any(phrase in mark for mark in marks), (phrase, marks))

        check_active_marks()
        dock = page.locator(".dock")
        dock.get_by_role("button", name="보기 방식 전환").tap()
        check_active_marks()
        dock.get_by_role("button", name="체화", exact=True).tap()
        self.assertEqual(all_marks.count(), 0)
        self.assertEqual(toggle.count(), 0)
        dock.get_by_role("button", name="체화 끝내기").tap()
        check_active_marks()

        listing.tap()
        dialog.locator(".mitem").first.get_by_role("button", name="삭제").tap()
        dialog.get_by_role("button", name="닫기", exact=True).tap()
        index, phrase = entries.pop(0)
        marked = page.locator(f'.sheet [data-sidx="{index}"] .study-underline').all_text_contents()
        self.assertFalse(any(phrase in mark for mark in marked))

        page.reload(wait_until="domcontentloaded")
        _open_nav_tab(page, "지문")
        self.assertEqual(toggle.get_attribute("aria-pressed"), "true")
        check_active_marks()
        toggle.tap()
        self.assertEqual(all_marks.count(), 0)

    def test_t2_f10_09_passage_audio_advances_and_single_sentence_stops(self) -> None:
        """Full audio moves the highlight and a tapped English sentence plays only its own clip."""
        manifest = json.loads((REPO_ROOT / 'src/content/passageAudio.json').read_text(encoding='utf8'))
        cues = manifest['mock-2026-09-18']['cues']
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        page.add_init_script("""(() => {
            window.audioStarts = [];
            const original = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function (...args) {
                const [, offset, duration] = args;
                window.audioStarts.push({ offset, duration: duration ?? null });
                return original.apply(this, args);
            };
        })();""")
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')
        dock = page.locator('.dock')
        entire = dock.get_by_role('button', name='전체 듣기', exact=True)
        stop = dock.get_by_role('button', name='음성 정지', exact=True)
        active = page.locator('.sheet [data-active-sidx].play')

        entire.tap()
        for index in range(3):
            page.locator(f'.sheet [data-active-sidx="{index}"].play').wait_for(
                state='visible', timeout=round(cues[index] * 1000) + 12000,
            )
        self.assertEqual(page.evaluate('window.audioStarts'), [{'offset': 0, 'duration': None}])
        stop.tap()
        self.assertEqual(active.count(), 0)

        page.get_by_role('button', name='문장 듣기', exact=True).tap()
        second = page.get_by_role('button', name=re.compile(r'^2번 문장 듣기'))
        second.tap()
        page.locator('.sheet [data-active-sidx="1"].play').wait_for(state='visible')
        self.assertEqual(second.get_attribute('aria-pressed'), 'true')
        self.assertAlmostEqual(page.evaluate('window.audioStarts.at(-1).offset'), cues[1])
        self.assertAlmostEqual(page.evaluate('window.audioStarts.at(-1).duration'), cues[2] - cues[1])
        entire.wait_for(state='visible', timeout=round((cues[2] - cues[1]) * 1000) + 10000)
        self.assertEqual(active.count(), 0)
        self.assertEqual(page.evaluate('window.audioStarts.length'), 2)

        dock.get_by_role('button', name='보기 방식 전환').tap()
        first = page.get_by_role('button', name=re.compile(r'^1번 문장 듣기'))
        first.focus()
        first.press('Enter')
        page.locator('.sheet [data-active-sidx="0"].play').wait_for(state='visible')
        self.assertAlmostEqual(page.evaluate('window.audioStarts.at(-1).duration'), cues[1])
        dock.get_by_role('button', name='체화', exact=True).tap()
        self.assertEqual(active.count(), 0)

    def test_t2_f10_passage_assistant_navigates_to_grounded_evidence(self) -> None:
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        page.route('**/api/auth/me', lambda route: route.fulfill(json={'user': {
            'id': 'reader', 'username': 'reader', 'displayName': 'Reader',
            'role': 'member', 'createdAt': '2026-12-07T00:00:00.000Z',
        }}))
        epoch = '1970-01-01T00:00:00.000Z'
        page.route('**/api/sync', lambda route: route.fulfill(json=(
            {'merged': route.request.post_data_json, 'syncedAt': epoch} if route.request.method == 'PUT' else {
                'updatedAt': epoch,
                'userState': {'userGrade': 4, 'tutorialSeenVersion': 0, 'uiPrefs': {},
                              'customFocus': {}, 'trash': {}, 'dailyNew': {}, 'dailyActivity': {},
                              'seenTitleIds': []},
                'fsrsStates': [],
            }
        )))
        calls = []
        enabled = True
        first_answer = '새 홍보 소책자를 준비하고 있어요.'

        def answer(route):
            if route.request.method == 'GET':
                route.fulfill(json={'enabled': enabled})
                return
            payload = route.request.post_data_json
            calls.append(payload)
            text = '다음 학기 신입생에게 학교를 소개하려고 만들어요.' if payload.get('history') else first_answer
            route.fulfill(json={'points': [{'text': text, 'evidence': [
                {'sentence': 2, 'quote': 'preparing a new school promotional brochure'},
            ]}]})

        page.route('**/api/passage-assistant', answer)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')
        opener = page.get_by_role('button', name='AI 질문', exact=True)
        opener.tap()
        dialog = page.get_by_role('dialog', name='AI 질문')
        composer = dialog.get_by_label('AI에 질문하기')
        dialog.get_by_role('button', name='세 줄 요약', exact=True).wait_for()
        self.assertNotIn('OpenAI', dialog.inner_text())
        grip = dialog.get_by_role('button', name=re.compile(r'^AI 질문 창 높이'))
        screen_height = VIEWPORT_MOBILE_360['height']
        self.assertAlmostEqual(dialog.bounding_box()['height'], screen_height * 0.62, delta=2)
        self.assertFalse(dialog.evaluate("element => element.matches(':modal')"))

        composer.fill('무엇을 준비하고 있어?')
        dialog.get_by_role('button', name='질문 보내기', exact=True).tap()
        evidence = dialog.get_by_role('button', name=re.compile(r'^2번 문장'))
        evidence.wait_for()
        self.assertEqual(calls, [{
            'passageId': 'mock-2026-09-18', 'action': 'question', 'question': '무엇을 준비하고 있어?',
        }])

        evidence.tap()
        dialog.wait_for(state='hidden')
        page.wait_for_function("document.activeElement.closest('[data-sidx]')?.dataset.sidx === '1'")
        assert_no_horizontal_overflow(page)

        opener.tap()
        dialog.get_by_text(first_answer, exact=True).wait_for()
        dialog.get_by_text('무엇을 준비하고 있어?', exact=True).wait_for()
        composer.fill('그걸 왜 만들어?')
        composer.press('Enter')
        dialog.get_by_text('다음 학기 신입생에게 학교를 소개하려고 만들어요.', exact=True).wait_for()
        self.assertEqual(calls[-1], {
            'passageId': 'mock-2026-09-18', 'action': 'question', 'question': '그걸 왜 만들어?',
            'history': [{'question': '무엇을 준비하고 있어?', 'answer': first_answer}],
        })
        self.assertEqual(dialog.get_by_role('region', name='AI 답변', exact=True).count(), 2)
        input_bounds = composer.bounding_box()
        self.assertIsNotNone(input_bounds)
        self.assertLessEqual(input_bounds['y'] + input_bounds['height'], VIEWPORT_MOBILE_360['height'])
        assert_no_horizontal_overflow(page)

        dialog.get_by_role('button', name='AI 질문 닫기', exact=True).tap()
        enabled = False
        opener.tap()
        dialog.get_by_text('AI 질문을 준비하고 있어요.', exact=True).wait_for()
        self.assertEqual(len(calls), 2)

        dialog.get_by_role('button', name='AI 질문 닫기', exact=True).tap()
        enabled = True
        opener.tap()
        composer.wait_for()
        touch = page.context.new_cdp_session(page)

        def swipe(x, start, end):
            touch.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': start}]})
            for step in range(1, 9):
                y = start + (end - start) * step / 8
                touch.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]})
            touch.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

        def resize_sheet(destination_top):
            bounds = grip.bounding_box()
            swipe(bounds['x'] + bounds['width'] / 2, bounds['y'] + 10, destination_top + 10)

        composer.fill('그 다음에는 어떤 일이 있었어?')
        resize_sheet(42)
        page.wait_for_function("document.querySelector('.passage-assistant').getBoundingClientRect().top < 20")
        resize_sheet(screen_height * 0.41)
        page.wait_for_function("""document.querySelector('.passage-assistant-handle')
            .getAttribute('aria-label').endsWith('중간 보기')""")
        self.assertAlmostEqual(dialog.bounding_box()['height'], screen_height * 0.62, delta=2)
        resize_sheet(screen_height * 0.59)
        page.wait_for_function("""document.querySelector('.passage-assistant-handle')
            .getAttribute('aria-label').endsWith('낮게 보기')""")
        grip.press('ArrowUp')
        self.assertAlmostEqual(dialog.bounding_box()['height'], screen_height * 0.62, delta=2)

        page.evaluate("""window.scrollTo(0, 0)
            window.addEventListener('scrollend', () => { window.readerSwipeEnded = true }, { once: true })""")
        swipe(125, 235, 90)
        page.wait_for_function('window.scrollY > 20 && window.readerSwipeEnded')
        self.assertTrue(dialog.is_visible())
        page.set_viewport_size({'width': 360, 'height': 420})
        page.wait_for_function("document.querySelector('.passage-assistant').getBoundingClientRect().bottom <= 421")
        self.assertLessEqual(composer.bounding_box()['y'] + composer.bounding_box()['height'], 420)
        page.set_viewport_size(VIEWPORT_MOBILE_360)
        self.assertEqual(composer.input_value(), '그 다음에는 어떤 일이 있었어?')
        page.wait_for_function("document.querySelector('.passage-assistant').getBoundingClientRect().bottom >= 739")
        touch.detach()
        composer.press('Enter')
        page.wait_for_function("document.querySelectorAll('.passage-assistant-answer').length === 3")
        dialog.get_by_role('region', name='AI 답변', exact=True).last.get_by_role('button', name=re.compile(r'^2번 문장')).wait_for()
        self.assertEqual(calls[-1]['question'], '그 다음에는 어떤 일이 있었어?')
        assert_no_horizontal_overflow(page)

    def test_t2_f10_unlisted_selection_uses_bilingual_context(self) -> None:
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')

        def select(sentence_index: int, phrase: str) -> None:
            body = page.locator(f'.sheet [data-sidx="{sentence_index}"] .sentence-text')
            body.evaluate("""(body, phrase) => {
                const text = body.firstChild;
                const offset = text.textContent.indexOf(phrase);
                if (offset < 0) throw new Error('Selection fixture is missing');
                const range = document.createRange();
                range.setStart(text, offset);
                range.setEnd(text, offset + phrase.trimEnd().length);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            }""", phrase)

        suggestions = page.get_by_role('group', name='뜻 추천')
        meaning = page.get_by_placeholder('뜻 입력 (선택)')
        for idx, phrase, korean in (
            (1, 'preparing', '준비하고'),
            (2, 'new printing company', '새로운 인쇄 업체와'),
        ):
            select(idx, phrase)
            suggestions.get_by_text('문맥 추천 · 지문 해석에서', exact=True).wait_for()
            suggestions.get_by_role('button', name=korean, exact=True).tap()
            self.assertEqual(meaning.input_value(), korean)
            page.locator('.sel-bar').get_by_role('button', name='취소', exact=True).tap()

        select(1, 'a ')
        suggestions.get_by_text('문장 해석', exact=True).wait_for()
        self.assertIn('현재 저희는', suggestions.locator('.meaning-context').inner_text())
        self.assertEqual(meaning.input_value(), '')
        self.assertEqual(suggestions.get_by_role('button').count(), 0)
        assert_no_horizontal_overflow(page)

    def test_t2_f10_meaning_suggestion_and_cram_leave_control_with_reader(self) -> None:
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')
        picker = page.get_by_role('tablist', name='지문 선택')
        picker.get_by_role('tab', name='21번', exact=True).tap()
        sentence = page.locator('.sheet [data-sidx="4"]')
        sentence.evaluate("""node => {
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const text = walker.currentNode;
                const start = text.textContent.indexOf('agenda');
                if (start < 0) continue;
                const range = document.createRange();
                range.setStart(text, start);
                range.setEnd(text, start + 'agenda'.length);
                window.getSelection().removeAllRanges();
                window.getSelection().addRange(range);
                return;
            }
            throw Error('Expected agenda in 21번');
        }""")
        choices = page.get_by_role('group', name='뜻 추천')
        choices.get_by_role('button', name='의제, 안건', exact=True).tap()
        meaning = page.get_by_placeholder('뜻 입력 (선택)')
        self.assertEqual(meaning.input_value(), '의제, 안건')
        meaning.fill('회의에서 논의할 안건')
        self.assertEqual(meaning.input_value(), '회의에서 논의할 안건')
        page.locator('.sel-bar').get_by_role('button', name='취소', exact=True).tap()

        dock = page.locator('.dock')
        dock.get_by_role('button', name='체화', exact=True).tap()
        dock.get_by_role('button', name='정답 보기', exact=True).tap()
        dock.get_by_role('button', name=re.compile(r'^보통')).tap()
        fsrs_state = """() => Object.fromEntries(Object.entries(localStorage)
            .filter(([key]) => key.startsWith('readon-fsrs:')))"""
        before = page.evaluate(fsrs_state)
        self.assertTrue(before)
        _open_nav_tab(page, '홈')
        page.get_by_role('button', name='시험 직전', exact=True).tap()
        page.get_by_role('button', name='복습 시작', exact=True).tap()
        page.locator('.recall-review-note').get_by_text(re.compile('시험 직전')).wait_for()
        dock.get_by_role('button', name='정답 보기', exact=True).tap()
        dock.get_by_role('button', name=re.compile(r'^다시')).tap()
        self.assertEqual(page.evaluate(fsrs_state), before)
        assert_no_horizontal_overflow(page)

    def test_t2_f10_cram_sweep_visits_each_section_before_retrying(self) -> None:
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        scope = page.get_by_role('group', name='훑을 범위')
        dock = page.locator('.dock')
        status = page.locator('.dockwrap').get_by_role('status')
        heading = page.locator('.phead h2')
        fsrs_state = """() => Object.fromEntries(Object.entries(localStorage)
            .filter(([key]) => key.startsWith('readon-fsrs:')))"""

        page.get_by_role('button', name='시험 직전', exact=True).tap()
        page.get_by_role('button', name='범위 훑기', exact=True).tap()
        scope.get_by_role('button', name='교과서', exact=True).tap()
        page.get_by_role('button', name='복습 시작', exact=True).tap()
        status.get_by_text(re.compile(r'범위 훑기.*1 / 7')).wait_for()
        first = heading.inner_text()
        active_sentence = page.locator('.sheet [data-active-sidx].cur').first
        first_sentence = active_sentence.get_attribute('data-active-sidx')
        before = page.evaluate(fsrs_state)

        dock.get_by_role('button', name='정답 보기', exact=True).tap()
        dock.get_by_role('button', name=re.compile(r'^다시')).tap()
        status.get_by_text(re.compile(r'범위 훑기.*2 / 7')).wait_for()
        self.assertEqual(heading.inner_text(), first)
        self.assertNotEqual(active_sentence.get_attribute('data-active-sidx'), first_sentence)
        self.assertEqual(page.get_by_role('button', name='헷갈린 표현 1개 다시').count(), 0)

        for index in range(2, 8):
            status.get_by_text(re.compile(rf'범위 훑기.*{index} / 7')).wait_for()
            dock.get_by_role('button', name='정답 보기', exact=True).tap()
            dock.get_by_role('button', name=re.compile(r'^쉬움')).tap()
        status.get_by_text('범위 훑기 완료 · 7곳 확인', exact=True).wait_for()
        self.assertNotEqual(heading.inner_text(), first)
        page.get_by_role('button', name='헷갈린 표현 1개 다시').tap()
        status.get_by_text(re.compile(r'헷갈린 표현 다시 보기.*1 / 1')).wait_for()
        self.assertEqual(heading.inner_text(), first)
        self.assertEqual(active_sentence.get_attribute('data-active-sidx'), first_sentence)
        dock.get_by_role('button', name='정답 보기', exact=True).tap()
        dock.get_by_role('button', name=re.compile(r'^보통')).tap()
        status.get_by_text('헷갈린 표현 확인 완료', exact=True).wait_for()
        self.assertEqual(page.evaluate(fsrs_state), before)
        assert_no_horizontal_overflow(page)

        page.reload()
        page.get_by_role('button', name='복습 시작', exact=True).wait_for()
        self.assertEqual(page.get_by_role('button', name='범위 훑기', exact=True).get_attribute('aria-pressed'), 'true')
        self.assertEqual(scope.get_by_role('button', name='교과서', exact=True).get_attribute('aria-pressed'), 'true')
        _open_nav_tab(page, '지문')
        dock.get_by_role('button', name='체화', exact=True).tap()
        status.get_by_text(re.compile(r'범위 훑기.*1 / 7')).wait_for()

    def test_t2_f10_10_inline_meaning_prefers_custom_text_and_leaves_audio_separate(self) -> None:
        """A user's meaning replaces its exact phrase until dismissed, including alongside sentence audio."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')

        sentence = page.locator('.sheet [data-sidx="1"]')
        sentence.evaluate('''(node) => {
            const wanted = 'promotional';
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const text = walker.currentNode;
                const start = text.textContent.indexOf(wanted);
                if (start < 0) continue;
                const range = document.createRange();
                range.setStart(text, start);
                range.setEnd(text, start + wanted.length);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                return;
            }
            throw Error('Expression not found');
        }''')
        meaning = '내가 입력한 홍보용'
        page.get_by_placeholder('뜻 입력 (선택)').fill(meaning)
        page.get_by_role('button', name=re.compile(r'해석 추가')).click()
        page.get_by_role('button', name='표현 표시', exact=True).tap()

        english = sentence.get_by_role('button', name='promotional, 한글 뜻 보기', exact=True)
        korean = sentence.get_by_role('button', name=f'{meaning}, 영어로 돌아가기', exact=True)
        english.tap()
        self.assertEqual(korean.inner_text(), meaning)
        self.assertIn(f'{meaning} brochure', sentence.inner_text())
        page.wait_for_timeout(4200)
        self.assertTrue(korean.is_visible())
        korean.tap()
        self.assertEqual(english.inner_text(), 'promotional')

        page.get_by_role('button', name='문장 듣기', exact=True).tap()
        english.focus()
        english.press('Enter')
        self.assertTrue(korean.is_visible())
        dock = page.locator('.dock')
        self.assertTrue(dock.get_by_role('button', name='전체 듣기', exact=True).is_visible())
        self.assertEqual(sentence.locator('[role="button"] [role="button"]').count(), 0)
        self.assertEqual(sentence.locator('svg').count(), 0)

        sentence.scroll_into_view_if_needed()
        point = sentence.evaluate("""node => {
            const word = 'teacher';
            const text = Array.from(node.querySelector('.sentence-text').childNodes).find(child =>
                child.nodeType === Node.TEXT_NODE && child.textContent.includes(word));
            const start = text.textContent.indexOf(word);
            const range = new Range();
            range.setStart(text, start);
            range.setEnd(text, start + word.length);
            const bounds = range.getBoundingClientRect();
            return [bounds.x + bounds.width / 2, bounds.y + bounds.height / 2];
        }""")
        page.touchscreen.tap(*point)
        stop = dock.get_by_role('button', name='음성 정지', exact=True)
        stop.wait_for(state='visible')
        stop.tap()
        self.assertTrue(korean.is_visible())

        shortcut = sentence.get_by_role('button', name=re.compile(r'^2번 문장 듣기'))
        shortcut.press('Enter')
        stop.wait_for(state='visible')
        stop.tap()

        dock.get_by_role('button', name='보기 방식 전환').tap()
        sentence = page.locator('.sheet [data-sidx="1"]')
        self.assertEqual(sentence.locator('svg').count(), 0)
        sentence.get_by_role('button', name='promotional, 한글 뜻 보기', exact=True).tap()
        self.assertIn(f'{meaning} brochure', sentence.inner_text())

    def test_t2_f10_11_reader_tools_keep_passage_position_and_underline_intact(self) -> None:
        """Changing either reading tool keeps the passage in place and leaves descenders underlined."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        enter_app_as_guest(page, self.base_url)
        _open_nav_tab(page, '지문')
        picker = page.get_by_role('tablist', name='지문 선택')
        picker.get_by_role('tab', name='41~42번', exact=True).tap()
        sheet = page.locator('.sheet')
        expression = page.get_by_role('button', name='표현 표시', exact=True)
        listening = page.get_by_role('button', name='문장 듣기', exact=True)
        before = sheet.bounding_box()
        assert before is not None

        for toolbar_button in (expression, listening, expression, listening):
            toolbar_button.tap()
            after = sheet.bounding_box()
            assert after is not None
            self.assertAlmostEqual(after['y'], before['y'], delta=0.5)
            if expression.get_attribute('aria-pressed') == 'true':
                for phrase in ('highlights', 'go against the predicted grain'):
                    underline = sheet.get_by_text(phrase, exact=True)
                    self.assertEqual(underline.evaluate('node => getComputedStyle(node).textDecorationSkipInk'), 'none')

    def test_t2_f10_04_mobile_390_primary_tap_targets_min_44px(self) -> None:
        """T2-F10-04: On 390x844 mobile, primary interactive touch targets meet >= 44px minimum size."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_390)
        enter_app_as_guest(page, self.base_url)

        # Home primary targets: nav tabs, main CTA, practice rows
        assert_min_tap_targets(page, "header .nav button", min_px=44.0, label="390 home nav tabs")
        assert_min_tap_targets(page, ".cta", min_px=44.0, label="390 home main CTA")
        assert_min_tap_targets(page, ".t-prac .row", min_px=44.0, label="390 home practice rows")

        # Passage bottom dock buttons (reading + recall)
        _open_nav_tab(page, "지문")
        assert_min_tap_targets(page, ".dock button", min_px=44.0, label="390 passage reading dock buttons")
        page.locator(".dock").get_by_role("button", name="체화", exact=True).click()
        assert_min_tap_targets(page, ".dock button", min_px=44.0, label="390 recall dock buttons")

        # Practice '제목·주장' choice buttons (.ttl-opts .opt)
        _open_nav_tab(page, "유형연습")
        prac_tabs = page.get_by_role("tablist", name="유형 선택")
        prac_tabs.get_by_role("button", name=re.compile(r"제목·주장|제목\s*판단")).or_(
            prac_tabs.get_by_role("tab", name=re.compile(r"제목·주장|제목\s*판단"))
        ).first.click()
        assert_min_tap_targets(page, ".ttl-opts button.opt", min_px=44.0, label="390 title choice buttons")

        card = page.locator(".card")
        baseline = card.bounding_box()
        assert baseline is not None
        sources = page.get_by_role("tablist", name="출처 선택")
        for source in ("교과서", "모의고사"):
            sources.get_by_role("tab", name=source, exact=True).click()
            for kind in ("무작위 배열", "어휘 변형", "제목·주장"):
                prac_tabs.get_by_role("button", name=kind, exact=True).click()
                box = card.bounding_box()
                assert box is not None
                self.assertAlmostEqual(box["x"], baseline["x"], delta=0.5)
                self.assertAlmostEqual(box["width"], baseline["width"], delta=0.5)
                assert_no_horizontal_overflow(page, f"390 {source} {kind}")

    def test_t2_f10_05_textbook_60_sentence_all_layout_combos_zero_overflow_360(self) -> None:
        """T2-F10-05: Cycling lr/tb x paired/separate x numbers on 60-sentence Textbook 2과 keeps 0 overflow at 360x740."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "지문")
        _select_source_tab(page, "교과서")
        page.get_by_role("tablist", name="지문 선택").get_by_role("tab", name="2과", exact=True).click()

        subheadings = ("Science Is for Everyone", "Classifying Galaxies", "Chasing Steve")
        dir_btn = page.locator(".dock").get_by_role("button", name="방향 전환")
        grp_btn = page.locator(".dock").get_by_role("button", name="보기 방식 전환")
        num_btn = page.locator(".dock").get_by_role("button", name="번호", exact=True)

        def check_state(label: str, expect_lr: bool) -> None:
            assert_no_select_elements(page, label)
            assert_no_horizontal_overflow(page, label)
            assert_dock_within_viewport(page, label)
            if expect_lr:
                assert_two_column_lr(page, label)
            sheet_txt = page.locator(".sheet").inner_text()
            for sub in subheadings:
                self.assertIn(sub, sheet_txt, f"[{label}] Missing subheading {sub!r} in Textbook 2과.")

        # State 1: lr + paired (default)
        check_state("360 tb2 lr+paired", expect_lr=True)

        # State 2: lr + separate
        grp_btn.click()
        check_state("360 tb2 lr+separate", expect_lr=True)

        # State 3: tb + separate
        dir_btn.click()
        check_state("360 tb2 tb+separate", expect_lr=False)

        # State 4: tb + paired
        grp_btn.click()
        check_state("360 tb2 tb+paired", expect_lr=False)

        # Toggle 번호 off & back on in lr + paired
        dir_btn.click()
        num_btn.click()
        check_state("360 tb2 lr+paired hideNumbers", expect_lr=True)
        num_btn.click()
        check_state("360 tb2 lr+paired showNumbers", expect_lr=True)


# ---------------------------------------------------------------------------
# Feature F-11 Boundary & Negative Tests (T2-F11-01..05)
# ---------------------------------------------------------------------------


class TestT2F11ReleaseResilienceBoundary(E2ETestCase):
    """T2-F11-01..05: API 404/405 JSON errors, corrupt localStorage resilience, dist Supabase scan, concurrent sync."""

    def test_t2_f11_01_unknown_api_route_returns_json_404_not_spa_html(self) -> None:
        """T2-F11-01: GET /api/does-not-exist returns 404 application/json {error: {code, message}} (not SPA HTML)."""
        self.require_api()
        client = self.new_api_client()
        resp = client.get("/api/does-not-exist")
        self.assertEqual(resp.status, 404, f"Expected 404 for unknown API route, got {resp.status}: {resp.text[:250]}")
        self.assertIn("application/json", resp.content_type.lower())
        self.assertNotIn("<html", resp.text.lower())
        self.assertIsInstance(resp.json_data, dict)
        err = resp.json_data.get("error")
        self.assertIsInstance(err, dict)
        self.assertTrue(err.get("code") and err.get("message"))

    def test_t2_f11_02_wrong_http_method_returns_405_or_404_json_never_500(self) -> None:
        """T2-F11-02: Wrong HTTP methods on API endpoints return 404/405 JSON error, never 500 or HTML."""
        self.require_api()
        client = self.new_api_client()
        probes = [
            ("DELETE /api/health", client.delete("/api/health")),
            ("GET /api/auth/login", client.get("/api/auth/login")),
            ("DELETE /api/sync", client.delete("/api/sync")),
        ]
        for label, resp in probes:
            self.assertIn(
                resp.status,
                (404, 405),
                f"[{label}] Expected 404 or 405 (never 500 or 200 HTML), got {resp.status} "
                f"(ct={resp.content_type!r}): {resp.text[:250]}",
            )
            self.assertIn("application/json", resp.content_type.lower(), f"[{label}] Expected JSON response.")
            self.assertIsInstance(resp.json_data, dict)
            err = resp.json_data.get("error")
            self.assertIsInstance(err, dict, f"[{label}] Expected {{error: {{code, message}}}} body.")

    def test_t2_f11_03_corrupt_localstorage_json_does_not_crash_app(self) -> None:
        """T2-F11-03: Seeding malformed JSON into localStorage before load renders app cleanly with 0 pageerrors."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        # Seed corrupt JSON BEFORE first navigation via add_init_script
        page.context.add_init_script(
            """() => {
                if (!window.__readonCorruptSeeded) {
                    window.__readonCorruptSeeded = true;
                    try {
                        localStorage.setItem('readon-fsrs:recall-meaning:local:mock-2026-09-18', '{corrupt::json');
                        localStorage.setItem('readon-daily-activity', 'not-json[[[');
                        localStorage.setItem('readon-daily-activity:local', '{broken');
                        localStorage.setItem('readon-user-grade', 'NaN');
                        localStorage.setItem('readon-ui-prefs', '{bad');
                        localStorage.setItem('readon-trash:recall-meaning', '[[[');
                    } catch (_) {}
                }
            }"""
        )

        enter_app_as_guest(page, self.base_url)

        # Navigate across Home -> Passage (18번) -> Practice to verify zero runtime crashes
        _open_nav_tab(page, "지문")
        self.assertGreater(page.locator("[data-sidx]").count(), 0, "Passage sentences must render despite corrupt localStorage.")
        _open_nav_tab(page, "유형연습")
        self.assertGreater(page.locator(".card").count(), 0, "Practice card must render despite corrupt localStorage.")

        diag = self.page_diagnostics(page)
        self.assertIsNotNone(diag)
        assert diag is not None
        self.assertEqual(diag.pageerrors, [], f"Corrupt localStorage caused uncaught pageerror(s): {diag.pageerrors}")

    def test_t2_f11_04_prod_dist_bundle_zero_supabase_strings(self) -> None:
        """T2-F11-04: Production build dist/assets/*.js contains zero leftover Supabase references."""
        ensure_dist_built(REPO_ROOT, build_mode="auto")
        assets_dir = Path(REPO_ROOT) / "dist" / "assets"
        self.assertTrue(assets_dir.is_dir(), f"Missing production assets directory: {assets_dir}")

        js_files = sorted(assets_dir.glob("*.js"))
        self.assertGreater(len(js_files), 0, f"No JS bundle files found in {assets_dir}")

        forbidden_patterns = [
            re.compile(r"supabase\.co", re.I),
            re.compile(r"VITE_SUPABASE", re.I),
            re.compile(r"@supabase/supabase-js", re.I),
        ]
        hits: list[str] = []
        for js_file in js_files:
            content = js_file.read_text(encoding="utf-8", errors="replace")
            for pat in forbidden_patterns:
                m = pat.search(content)
                if m:
                    hits.append(f"{js_file.name}: matched {m.group(0)!r}")

        self.assertEqual(
            hits,
            [],
            f"Production dist bundle still contains legacy Supabase strings: {hits}",
        )

    def test_t2_f11_05_concurrent_put_sync_burst_5_parallel_no_lock_errors(self) -> None:
        """T2-F11-05: 5 parallel PUT /api/sync requests for same user all return 200 (zero 500/lock errors) with consistent GET."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite)

        username = self.unique_username("burst")
        reg_client = self.new_api_client()
        r_reg = reg_client.post(
            "/api/auth/register",
            json_body={
                "username": username,
                "displayName": "Burst User",
                "password": "pass1234",
                "inviteCode": invite,
            },
        )
        self.assertEqual(r_reg.status, 201, f"Burst user registration failed: {r_reg.text[:250]}")
        session_cookie = reg_client.get_cookie("readon_session")
        self.assertTrue(session_cookie, "Expected readon_session cookie after registration.")

        base_url = self.base_url

        def send_sync(idx: int) -> tuple[int, int, Any, str]:
            c = ApiClient(base_url)
            c.set_raw_cookie(f"readon_session={session_cookie}")
            ts = f"2026-10-02T10:00:0{idx}.000Z"
            payload = {
                "updatedAt": ts,
                "userState": {
                    "userGrade": 3,
                    "tutorialSeenVersion": 1,
                    "uiPrefs": {"lastPassageId": "mock-2026-09-18"},
                    "customFocus": {"recall-meaning": {}, "recall-cloze": {}},
                    "trash": {"recall-meaning": {}, "recall-cloze": {}},
                    "dailyNew": {"recall-meaning": {}, "recall-cloze": {}},
                    "dailyActivity": {"2026-10-02": idx + 1},
                    "seenTitleIds": [f"mock-2026-09-18:en:{idx + 1}"],
                },
                "fsrsStates": [
                    {
                        "pipeline": "recall-meaning",
                        "scopeId": "mock-2026-09-18",
                        "updatedAt": ts,
                        "cards": {
                            f"mock-2026-09-18:{idx}:burst_{idx}": {
                                "due": "2026-10-12T00:00:00.000Z",
                                "stability": 4.0 + idx,
                                "difficulty": 5.0,
                                "elapsed_days": 1,
                                "scheduled_days": 4,
                                "learning_steps": 0,
                                "reps": 1,
                                "lapses": 0,
                                "state": 2,
                                "last_review": ts,
                            }
                        },
                    }
                ],
            }
            resp = c.put("/api/sync", json_body=payload)
            return idx, resp.status, resp.json_data, resp.text[:300]

        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
            futures = [pool.submit(send_sync, i) for i in range(5)]
            results = [f.result() for f in futures]

        for idx, status, jdata, raw in results:
            self.assertEqual(
                status,
                200,
                f"Concurrent PUT /api/sync #{idx} failed with HTTP {status} (expected 200, zero 500/SQLITE_BUSY): {raw}",
            )
            self.assertIsInstance(jdata, dict)
            self.assertIn("merged", jdata)
            self.assertIn("syncedAt", jdata)

        # Final GET /api/sync must return valid, consistent snapshot
        final_resp = reg_client.get("/api/sync")
        self.assertEqual(final_resp.status, 200, f"Final GET /api/sync failed: {final_resp.text[:300]}")
        snap = final_resp.json_data
        self.assertIsInstance(snap, dict)
        self.assertIn("userState", snap)
        self.assertIn("fsrsStates", snap)

        act_val = snap["userState"]["dailyActivity"].get("2026-10-02", 0)
        self.assertGreaterEqual(act_val, 1, f"Final dailyActivity missing after concurrent burst: {snap['userState']}")
        self.assertLessEqual(act_val, 5)
        seen_ids = snap["userState"].get("seenTitleIds", [])
        self.assertGreaterEqual(len(seen_ids), 1, "Expected persisted seenTitleIds after concurrent burst.")
        self.assertEqual(len(seen_ids), len(set(seen_ids)), f"Duplicate seenTitleIds after concurrent burst: {seen_ids}")
        matching_states = [
            s for s in snap["fsrsStates"]
            if s.get("pipeline") == "recall-meaning" and s.get("scopeId") == "mock-2026-09-18"
        ]
        self.assertEqual(len(matching_states), 1)
        self.assertGreaterEqual(len(matching_states[0].get("cards", {})), 1)
