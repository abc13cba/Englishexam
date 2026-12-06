"""Tier 2 E2E Boundary, Corner & Negative Tests — Feature F-07 (5 tests).

Covers:
- T2-F07-01: Vocab Transform submitting with 0 selected words ('모두 맞음으로 채점')
- T2-F07-02: `무작위 배열` clicking filled slot removes before completion and locks after completion
- T2-F07-03: `제목·주장` option click locks answer and prevents double-incrementing dailyActivity
- T2-F07-04: Textbook `제목·주장` cycling past all sets wraps cleanly without crash or empty options
- T2-F07-05: Trashing all active passage cards shows empty-state & disables `체화`, `전체 복구` recovers
"""

from __future__ import annotations

import re

from playwright.sync_api import Page

from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    enter_app_as_guest,
    open_vocab_modal,
)


def _open_nav_tab(page: Page, tab_name: str) -> None:
    nav = page.get_by_role("navigation", name="주요 메뉴")
    nav.get_by_role("button", name=tab_name, exact=True).click()


def _select_source_tab(page: Page, source_name: str) -> None:
    tabs = page.get_by_role("tablist", name="출처 선택")
    tabs.get_by_role("tab", name=source_name, exact=True).click()


def _open_practice_tab(page: Page, pattern: re.Pattern[str], label: str) -> None:
    prac_tabs = page.get_by_role("tablist", name="유형 선택")
    btn = prac_tabs.get_by_role("tab", name=pattern).or_(prac_tabs.get_by_role("button", name=pattern))
    if btn.count() == 0:
        raise AssertionError(f"Practice tab matching {label!r} not found in '유형 선택' tablist.")
    btn.first.click()


def _total_daily_activity(page: Page) -> int:
    return int(
        page.evaluate(
            """() => {
                let sum = 0;
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (!k || !k.startsWith('readon-daily-activity')) continue;
                    try {
                        const obj = JSON.parse(localStorage.getItem(k) || '{}');
                        if (obj && typeof obj === 'object') {
                            for (const v of Object.values(obj)) {
                                if (typeof v === 'number' && Number.isFinite(v)) sum += v;
                            }
                        }
                    } catch (_) {}
                }
                return sum;
            }"""
        )
    )


class TestT2F07AppIntegrationBoundary(E2ETestCase):
    """T2-F07-01..05: Corner and boundary behaviors for integrated practice banks & recall trash lifecycle."""

    def test_t2_f07_01_vocab_transform_zero_selected_grades_cleanly(self) -> None:
        """T2-F07-01: Clicking '모두 맞음으로 채점' with 0 selected .vword buttons grades cleanly and updates FSRS."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "모의고사")
        _open_practice_tab(page, re.compile(r"어휘\s*변형"), "어휘 변형")

        vwords = page.locator(".vpassage button.vword")
        slot_count = vwords.count()
        self.assertGreaterEqual(slot_count, 1, "Expected >= 1 clickable vocab transform slot (.vword).")
        self.assertEqual(
            page.locator('.vpassage button.vword[aria-pressed="true"]').count(),
            0,
            "Initially 0 vocab transform slots should be selected.",
        )

        submit_btn = page.get_by_role("button", name=re.compile(r"모두\s*맞음으로\s*채점"))
        self.assertGreater(submit_btn.count(), 0, "Expected '모두 맞음으로 채점' button when 0 slots selected.")
        submit_btn.first.click()

        # Graded feedback + full breakdown list + disabled vwords + vocab-transform FSRS written
        result_banner = page.locator(".result")
        result_banner.wait_for(state="visible", timeout=5000)
        vitems = page.locator(".vlist .vitem")
        self.assertEqual(
            vitems.count(),
            slot_count,
            f"Breakdown .vlist should explain all {slot_count} transform slots, got {vitems.count()}.",
        )
        for idx in range(slot_count):
            self.assertTrue(
                vwords.nth(idx).is_disabled(),
                f"After grading, .vword[{idx}] must be disabled.",
            )

        vocab_fsrs_count = int(
            page.evaluate(
                """() => {
                    let count = 0;
                    for (let i = 0; i < localStorage.length; i++) {
                        const k = localStorage.key(i);
                        if (!k || !k.startsWith('readon-fsrs:vocab-transform:')) continue;
                        const parsed = JSON.parse(localStorage.getItem(k) || '{}');
                        count += Object.keys(parsed.cards || {}).length;
                    }
                    return count;
                }"""
            )
        )
        self.assertGreaterEqual(
            vocab_fsrs_count,
            1,
            "Grading Vocab Transform with 0 selected slots must still create a vocab-transform FSRS card.",
        )

    def test_t2_f07_02_arrange_click_filled_slot_removes_before_completion_and_locks_after(self) -> None:
        """T2-F07-02: Clicking a filled slot in '무작위 배열' unpicks it pre-completion and locks post-completion."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "모의고사")
        _open_practice_tab(page, re.compile(r"무작위\s*배열"), "무작위 배열")

        # Select short 5-sentence passage '20번' via pill bar
        sec_pick = page.get_by_role("tablist", name=re.compile(r"지문\s*선택"))
        sec_pick.get_by_role("tab", name="20번", exact=True).click()

        pool_opts = page.locator(".opt-list button.opt")
        self.assertEqual(pool_opts.count(), 5, "Mock 20번 must render exactly 5 shuffled sentence options.")

        # Pick 2 pool options
        pool_opts.nth(0).click()
        pool_opts.nth(1).click()
        self.assertIn("2/5문장", page.locator(".qmeta").inner_text())

        filled_slots = page.locator("button.slot.fill")
        self.assertEqual(filled_slots.count(), 2, "Expected 2 filled slot buttons after picking 2 sentences.")

        # Click first filled slot to remove it back to pool
        filled_slots.first.click()
        self.assertIn(
            "1/5문장",
            page.locator(".qmeta").inner_text(),
            "Clicking a filled slot before completion must decrement picked count from 2/5 to 1/5.",
        )
        self.assertEqual(filled_slots.count(), 1)
        self.assertNotIn(
            "used",
            pool_opts.nth(0).get_attribute("class") or "",
            "Removed sentence option must become re-usable in .opt-list.",
        )

        # Complete all 5 sentences
        for idx in range(5):
            cls = pool_opts.nth(idx).get_attribute("class") or ""
            if "used" not in cls.split():
                pool_opts.nth(idx).click()

        # A full arrangement remains editable until the learner submits it.
        placed = page.locator("button.slot.fill span")
        original_order = placed.all_inner_texts()
        grip = page.get_by_role("button", name="2번 문장 순서 바꾸기")
        grip.scroll_into_view_if_needed()
        page.evaluate("window.scrollTo(0, 0)")
        start = grip.bounding_box()
        target = page.get_by_role("button", name="1번 문장 순서 바꾸기").bounding_box()
        assert start is not None and target is not None
        page.mouse.move(start["x"] + start["width"] / 2, start["y"] + start["height"] / 2)
        page.mouse.down()
        page.wait_for_timeout(300)
        page.mouse.move(target["x"] + target["width"] / 2, target["y"] + target["height"] / 2, steps=8)
        page.mouse.up()
        self.assertEqual(placed.all_inner_texts(), [original_order[1], original_order[0], *original_order[2:]])

        page.get_by_role("button", name="1번 문장 순서 바꾸기").click()
        page.get_by_role("button", name="아래로 이동").click()
        self.assertEqual(placed.all_inner_texts(), original_order)
        self.assertEqual(page.locator(".result").count(), 0)
        page.get_by_role("button", name="채점하기", exact=True).click()
        page.locator(".result").wait_for(state="visible", timeout=5000)
        self.assertIn("5/5문장", page.locator(".qmeta").inner_text())

        # All filled slots must be disabled after completion
        completed_slots = page.locator("button.slot.fill")
        self.assertEqual(completed_slots.count(), 5)
        for idx in range(5):
            self.assertTrue(
                completed_slots.nth(idx).is_disabled(),
                f"Filled slot #{idx + 1} must be disabled after completing arrangement.",
            )

    def test_t2_f07_03_title_claim_option_click_locks_answer_and_no_double_activity(self) -> None:
        """T2-F07-03: Clicking an option in '제목·주장' locks answer; clicking a 2nd option does not change grade or double-count activity."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "모의고사")
        _open_practice_tab(page, re.compile(r"제목·주장"), "제목·주장")

        opts = page.locator(".ttl-opts button.opt")
        self.assertEqual(opts.count(), 5, "Expected 5 options in '제목·주장'.")

        activity_before = _total_daily_activity(page)

        # First pick
        opts.nth(0).click()
        page.get_by_role("button", name="다음 문제").wait_for(state="visible", timeout=5000)

        classes_after_first = [opts.nth(i).get_attribute("class") or "" for i in range(5)]
        self.assertTrue(
            any("ok" in c.split() for c in classes_after_first),
            f"Expected one option marked '.ok' after answering, got classes={classes_after_first}",
        )
        activity_after_first = _total_daily_activity(page)
        self.assertEqual(
            activity_after_first,
            activity_before + 1,
            f"Answering once should increment dailyActivity by 1 ({activity_before} -> {activity_after_first}).",
        )

        # Attempt clicking second option (may be disabled or ignored by handler)
        second_opt = opts.nth(1)
        if not second_opt.is_disabled():
            second_opt.click()
            page.wait_for_timeout(150)

        classes_after_second = [opts.nth(i).get_attribute("class") or "" for i in range(5)]
        self.assertEqual(
            classes_after_second,
            classes_after_first,
            "Second click on another option must NOT change picked/graded option states.",
        )
        activity_after_second = _total_daily_activity(page)
        self.assertEqual(
            activity_after_second,
            activity_after_first,
            f"Second click double-incremented dailyActivity ({activity_after_first} -> {activity_after_second})!",
        )

    def test_t2_f07_04_textbook_title_claim_cycling_past_all_sets_wraps_cleanly(self) -> None:
        """T2-F07-04: Cycling through 6 consecutive Textbook EN '제목·주장' rounds (past all 4 sets) wraps cleanly."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "교과서")
        _open_practice_tab(page, re.compile(r"제목·주장"), "제목·주장")

        # Ensure EN subtab active
        lang_tablist = page.get_by_role("tablist", name=re.compile(r"제목·주장"))
        self.assertGreater(
            lang_tablist.count(),
            0,
            "F-01/F-07 requirement: '제목·주장' language tablist not found.",
        )
        lang_tablist.first.get_by_role("tab", name=re.compile(r"영어")).or_(
            lang_tablist.first.get_by_role("button", name=re.compile(r"영어"))
        ).first.click()

        for round_idx in range(1, 7):
            excerpt = page.locator(".qexcerpt").inner_text().strip()
            self.assertGreater(len(excerpt), 1000, f"Round {round_idx}: Textbook full passage seems truncated.")
            self.assertFalse(
                excerpt.endswith("…") or excerpt.endswith("..."),
                f"Round {round_idx}: Full textbook passage must NEVER end with ellipsis truncation.",
            )

            opts = page.locator(".ttl-opts button.opt")
            self.assertEqual(
                opts.count(),
                5,
                f"Round {round_idx}: Expected exactly 5 options after wrapping past textbook sets.",
            )
            for opt_i in range(5):
                txt = opts.nth(opt_i).inner_text().strip()
                self.assertGreater(len(txt), 3, f"Round {round_idx}: Option #{opt_i + 1} is empty: {txt!r}")

            opts.first.click()
            next_btn = page.get_by_role("button", name="다음 문제")
            next_btn.wait_for(state="visible", timeout=5000)
            next_btn.click()

    def test_t2_f07_05_trash_all_passage_cards_shows_empty_and_restore_all_recovers(self) -> None:
        """T2-F07-05: Trashing all active cards in Mock 20번 shows empty state & disables '체화'; '전체 복구' restores all."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "지문")
        _select_source_tab(page, "모의고사")
        page.get_by_role("tablist", name="지문 선택").get_by_role("tab", name="20번", exact=True).click()

        dialog = open_vocab_modal(page)
        active_tab = dialog.get_by_role("tab", name=re.compile(r"체화\s*목록"))
        active_tab.click()

        delete_btns = dialog.locator(".mitem").get_by_role("button", name="삭제", exact=True)
        initial_count = delete_btns.count()
        self.assertGreater(initial_count, 0, "Expected Mock 20번 to have >= 1 active recall card.")

        for _ in range(initial_count):
            delete_btns.first.click()

        # Verify empty state inside modal
        self.assertIn("체화 목록 (0)", active_tab.inner_text())
        self.assertRegex(
            dialog.locator(".modal-empty").inner_text(),
            r"활성\s*어휘가\s*없습니다",
            "Trashing all cards must render the empty-state guidance message.",
        )

        # Close modal and verify bottom dock '체화' button is disabled
        dialog.get_by_role("button", name="닫기").click()
        dialog.wait_for(state="hidden", timeout=5000)

        recall_btn = page.locator(".dock").get_by_role("button", name="체화", exact=True)
        self.assertTrue(
            recall_btn.is_disabled(),
            "Bottom dock '체화' button must be disabled when all active cards in passage are trashed.",
        )

        # Re-open modal -> Trash tab -> '전체 복구'
        dialog = open_vocab_modal(page)
        trash_tab = dialog.get_by_role("tab", name=re.compile(r"휴지통"))
        self.assertIn(f"휴지통 ({initial_count})", trash_tab.inner_text())
        trash_tab.click()

        restore_all_btn = dialog.get_by_role("button", name="전체 복구", exact=True)
        restore_all_btn.wait_for(state="visible", timeout=5000)
        restore_all_btn.click()

        self.assertIn("휴지통 (0)", trash_tab.inner_text())
        self.assertIn("휴지통이 비어 있습니다.", dialog.locator(".modal-empty").inner_text())
        self.assertIn(f"체화 목록 ({initial_count})", dialog.get_by_role("tab", name=re.compile(r"체화\s*목록")).inner_text())

        # Close modal and verify '체화' button is enabled again
        dialog.get_by_role("button", name="닫기").click()
        dialog.wait_for(state="hidden", timeout=5000)
        self.assertFalse(
            recall_btn.is_disabled(),
            "Bottom dock '체화' button must be re-enabled after '전체 복구'.",
        )
