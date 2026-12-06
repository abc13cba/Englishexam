"""Tier 1 E2E Tests: F-07 (App Integration of Generated Banks & Preserve Arrange).

Covers 5 isolated happy-path tests:
- T1-F07-01..05 (F-07)
"""

from __future__ import annotations

import json
import re

from playwright.sync_api import Locator, Page

from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    NodeRunner,
    enter_app_as_guest,
)


def _nav_button(page: Page, name: str) -> Locator:
    return page.get_by_role("navigation", name="주요 메뉴").get_by_role("button", name=name)


def _practice_tab(page: Page, pattern: re.Pattern[str] | str) -> Locator:
    tablist = page.get_by_role("tablist", name="유형 선택")
    return tablist.get_by_role("tab", name=pattern).or_(tablist.get_by_role("button", name=pattern))


def _source_tab(page: Page, name: str) -> Locator:
    tablist = page.get_by_role("tablist", name="출처 선택")
    return tablist.get_by_role("tab", name=name).or_(tablist.get_by_role("button", name=name))


def _get_local_storage(page: Page) -> dict[str, str]:
    return page.evaluate(
        "() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k) || '']))"
    )


def _extract_seen_title_ids(storage: dict[str, str]) -> list[str]:
    """Find seenTitleIds across owner-scoped localStorage keys (direct key or nested userState JSON)."""
    found: list[str] = []
    for k, v in storage.items():
        if not v:
            continue
        if k.startswith("readon-seen-titles:") or "seentitle" in k.lower():
            try:
                parsed = json.loads(v)
                if isinstance(parsed, list):
                    found.extend(str(x) for x in parsed)
            except (ValueError, TypeError):
                pass
        else:
            try:
                parsed = json.loads(v)
                if isinstance(parsed, dict):
                    if isinstance(parsed.get("seenTitleIds"), list):
                        found.extend(str(x) for x in parsed["seenTitleIds"])
                    elif isinstance(parsed.get("userState"), dict) and isinstance(
                        parsed["userState"].get("seenTitleIds"), list
                    ):
                        found.extend(str(x) for x in parsed["userState"]["seenTitleIds"])
            except (ValueError, TypeError):
                pass
    return list(dict.fromkeys(found))


class TestTier1F07AppIntegration(E2ETestCase):
    """F-07: App Integration of Generated Banks & Preserve Arrange (T1-F07-01..05)."""

    def test_t1_f07_01_title_claim_ui_full_passage_and_trap_reasons(self) -> None:
        """T1-F07-01: 제목·주장 UI renders full passage without '…', 5 options, and reveals Korean trap reasons."""
        # Fetch full mock passage first/last sentences from source corpus to verify zero truncation
        res = self.node_runner().eval_ts(
            f"""
const SENTINEL = {json.dumps(NodeRunner.JSON_SENTINEL)};
const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
const map = mock2026SepG2Passages.map(p => ({{
  id: p.id,
  first: p.sentences[0].en,
  last: p.sentences[p.sentences.length - 1].en,
}}));
console.log(SENTINEL + JSON.stringify({{ passages: map }}));
"""
        )
        self.assertEqual(res.returncode, 0, f"Failed to read mock passages: {res.stderr}")
        passages_meta = res.json_data["passages"]

        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        title_tab = _practice_tab(page, re.compile(r"제목·주장"))
        self.assertGreater(title_tab.count(), 0, "Practice tab bar must contain '제목·주장' tab.")
        title_tab.first.click()

        excerpt = page.locator(".qexcerpt").first
        excerpt.wait_for(state="visible", timeout=8000)
        excerpt_text = excerpt.inner_text().strip()
        self.assertTrue(len(excerpt_text) > 100, f"Full passage excerpt seems unexpectedly short: {excerpt_text!r}")
        self.assertFalse(
            excerpt_text.endswith("…") or excerpt_text.endswith("..."),
            f"Full passage in 제목·주장 must NEVER be truncated with ellipsis: ...{excerpt_text[-60:]!r}",
        )

        # Verify both first AND last sentence of the matched passage appear in .qexcerpt
        matched = [p for p in passages_meta if p["first"] in excerpt_text]
        self.assertTrue(
            matched,
            f"Rendered 제목·주장 passage does not match any mock passage first sentence. Excerpt head: {excerpt_text[:120]!r}",
        )
        self.assertIn(
            matched[0]["last"],
            excerpt_text,
            f"Rendered 제목·주장 passage for {matched[0]['id']} is missing its final sentence (truncated!).",
        )

        opts = page.locator(".ttl-opts .opt, .opt-list .opt")
        self.assertEqual(opts.count(), 5, f"제목·주장 must render exact 5 choices, found {opts.count()}.")

        # Snapshot pre-pick card text to confirm Korean explanation appears upon grading
        card = page.locator(".qcard, main").first
        before_text = card.inner_text()

        opts.first.click()
        page.wait_for_timeout(200)

        ok_marker = page.locator(".ttl-opts .opt.ok, .opt-list .opt.ok, [data-correct='true']")
        self.assertGreater(
            ok_marker.count(),
            0,
            "Selecting a 제목·주장 choice must visually highlight the correct option (.ok).",
        )

        after_text = card.inner_text()
        self.assertGreater(
            len(after_text),
            len(before_text) + 15,
            "Selecting a 제목·주장 choice must reveal Korean trap/answer explanations from the generated bank.",
        )
        # Ensure Korean explanation text (reason / trap feedback) is rendered
        added_lines = [line.strip() for line in after_text.splitlines() if line.strip() and line.strip() not in before_text]
        added_joined = " ".join(added_lines)
        self.assertRegex(
            added_joined,
            r"[가-힣]{4,}",
            f"Post-answer 제목·주장 view must display Korean explanation/reason text. Added text: {added_joined!r}",
        )

        next_btn = page.get_by_role("button", name=re.compile(r"다음\s*문제"))
        self.assertGreater(next_btn.count(), 0, "Post-answer 제목·주장 view must show a '다음 문제' button.")

    def test_t1_f07_02_title_claim_tracks_seen_ids_and_rotates(self) -> None:
        """T1-F07-02: Answering 제목·주장 records seenTitleIds and '다음 문제' rotates to a different question."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        title_tab = _practice_tab(page, re.compile(r"제목·주장"))
        self.assertGreater(title_tab.count(), 0, "Practice tab bar must contain '제목·주장' tab.")
        title_tab.first.click()

        opts = page.locator(".ttl-opts .opt, .opt-list .opt")
        opts.first.wait_for(state="visible", timeout=8000)
        self.assertEqual(opts.count(), 5, "Expected 5 options for first 제목·주장 question.")
        first_opt_texts = [t.strip() for t in opts.all_inner_texts()]

        opts.first.click()
        page.wait_for_timeout(200)

        seen_after_1 = _extract_seen_title_ids(_get_local_storage(page))
        self.assertGreaterEqual(
            len(seen_after_1),
            1,
            "Answering a 제목·주장 question must persist its ID in seenTitleIds in localStorage (F-07 rotation contract).",
        )

        next_btn = page.get_by_role("button", name=re.compile(r"다음\s*문제"))
        next_btn.first.click()
        page.wait_for_timeout(200)

        second_opt_texts = [t.strip() for t in opts.all_inner_texts()]
        self.assertNotEqual(
            first_opt_texts,
            second_opt_texts,
            "Clicking '다음 문제' must rotate to a different 제목·주장 question without immediately repeating.",
        )

        opts.first.click()
        page.wait_for_timeout(200)
        seen_after_2 = _extract_seen_title_ids(_get_local_storage(page))
        self.assertGreater(
            len(seen_after_2),
            len(seen_after_1),
            f"Answering a second 제목·주장 question must record a new unseen ID in seenTitleIds "
            f"(before={seen_after_1}, after={seen_after_2}).",
        )

    def test_t1_f07_03_vocab_transform_ui_uses_generated_pool_one_per_sentence(self) -> None:
        """T1-F07-03: Vocab Transform UI renders clickable .vword buttons (<=1/sentence), toggles, grades with badges."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        vocab_tab = _practice_tab(page, re.compile(r"어휘\s*변형"))
        vocab_tab.first.click()

        # Select 18번 explicitly (10 sentences) for deterministic sentence-bound verification
        sec_pick = page.locator(".pick.sec-pick").first
        sec_pick.wait_for(state="visible", timeout=8000)
        sec_pick.get_by_role("tab", name="18번").or_(sec_pick.get_by_role("button", name="18번")).first.click()
        page.wait_for_timeout(150)

        vwords = page.locator(".vpassage button[aria-pressed], .vword")
        vwords.first.wait_for(state="visible", timeout=8000)
        vcount = vwords.count()
        self.assertGreaterEqual(vcount, 1, "Vocab Transform UI must render at least 1 clickable .vword token for 18번.")
        self.assertLessEqual(
            vcount,
            10,
            f"18번 has 10 sentences; 1-per-sentence rule requires <= 10 .vword buttons, found {vcount}.",
        )

        # Toggle first .vword on -> off -> on
        first_word = vwords.first
        self.assertEqual(first_word.get_attribute("aria-pressed"), "false")
        first_word.click()
        self.assertEqual(first_word.get_attribute("aria-pressed"), "true")
        first_word.click()
        self.assertEqual(first_word.get_attribute("aria-pressed"), "false")
        first_word.click()
        self.assertEqual(first_word.get_attribute("aria-pressed"), "true")

        # Grade submission
        submit_btn = page.get_by_role("button", name=re.compile(r"채점"))
        self.assertGreater(submit_btn.count(), 0, "Vocab Transform submit ('채점') button not found.")
        submit_btn.first.click()
        page.wait_for_timeout(200)

        result_box = page.locator(".result")
        result_box.first.wait_for(state="visible", timeout=5000)
        self.assertTrue(first_word.is_disabled(), "Vocab transform .vword buttons must be disabled after grading.")

        vlist = page.locator(".vlist")
        vlist.first.wait_for(state="visible", timeout=5000)
        vlist_text = vlist.first.inner_text()
        self.assertRegex(
            vlist_text,
            r"(유의어|반의어|꼬인어)",
            f"Post-grade breakdown (.vlist) must show 유의어/반의어/꼬인어 badges. Text: {vlist_text[:300]!r}",
        )
        self.assertIn(
            "→",
            vlist_text,
            f"Post-grade breakdown (.vlist) must display 'shown → original' mapping. Text: {vlist_text[:300]!r}",
        )

    def test_t1_f07_04_arrange_works_end_to_end_on_mock_and_updates_fsrs(self) -> None:
        """T1-F07-04: 무작위 배열 works end-to-end on Mock 20번 (5 sentences) and updates arrange FSRS."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        _source_tab(page, "모의고사").click()
        _practice_tab(page, re.compile(r"무작위\s*배열")).first.click()

        sec_pick = page.locator(".pick.sec-pick").first
        sec_pick.wait_for(state="visible", timeout=8000)
        sec_pick.get_by_role("tab", name="20번").or_(sec_pick.get_by_role("button", name="20번")).first.click()
        page.wait_for_timeout(150)

        opts = page.locator(".opt-list .opt")
        opts.first.wait_for(state="visible", timeout=8000)
        self.assertEqual(opts.count(), 5, f"Mock 20번 has 5 sentences; expected 5 arrange options, found {opts.count()}.")

        for idx in range(5):
            opts.nth(idx).click()
            page.wait_for_timeout(50)

        page.get_by_role("button", name="채점하기", exact=True).click()
        result_box = page.locator(".result")
        result_box.first.wait_for(state="visible", timeout=5000)

        storage = _get_local_storage(page)
        arr_keys = [k for k in storage if k.startswith("readon-fsrs:arrange:")]
        self.assertTrue(
            arr_keys,
            f"Completing 무작위 배열 must write a 'readon-fsrs:arrange:*' FSRS key. Keys: {sorted(storage)}",
        )
        parsed = json.loads(storage[arr_keys[0]])
        cards = parsed.get("cards", parsed) if isinstance(parsed, dict) else {}
        self.assertIn(
            "mock-2026-09-20",
            cards,
            f"Expected 'mock-2026-09-20' in arrange FSRS cards, got keys: {list(cards.keys())}",
        )

    def test_t1_f07_05_arrange_works_on_textbook_subheading_and_updates_fsrs(self) -> None:
        """T1-F07-05: 무작위 배열 works on Textbook '2과 · Science Is for Everyone' (6 sents) and updates FSRS."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        _source_tab(page, "교과서").click()
        _practice_tab(page, re.compile(r"무작위\s*배열")).first.click()

        sec_pick = page.locator(".pick.sec-pick").first
        sec_pick.wait_for(state="visible", timeout=8000)
        target_pill = sec_pick.get_by_role("tab", name=re.compile(r"Science Is for Everyone")).or_(
            sec_pick.get_by_role("button", name=re.compile(r"Science Is for Everyone"))
        )
        self.assertGreater(target_pill.count(), 0, "Textbook section pill 'Science Is for Everyone' not found.")
        target_pill.first.click()
        page.wait_for_timeout(150)

        opts = page.locator(".opt-list .opt")
        opts.first.wait_for(state="visible", timeout=8000)
        self.assertEqual(
            opts.count(),
            6,
            f"'2과 · Science Is for Everyone' has 6 sentences; expected 6 arrange options, found {opts.count()}.",
        )

        for idx in range(6):
            opts.nth(idx).click()
            page.wait_for_timeout(50)

        page.get_by_role("button", name="채점하기", exact=True).click()
        result_box = page.locator(".result")
        result_box.first.wait_for(state="visible", timeout=5000)

        storage = _get_local_storage(page)
        arr_keys = [k for k in storage if k.startswith("readon-fsrs:arrange:")]
        self.assertTrue(
            arr_keys,
            f"Completing textbook 무작위 배열 must write 'readon-fsrs:arrange:*'. Keys: {sorted(storage)}",
        )
        parsed = json.loads(storage[arr_keys[0]])
        cards = parsed.get("cards", parsed) if isinstance(parsed, dict) else {}
        self.assertIn(
            "tb-neungyul-2-l2::0",
            cards,
            f"Expected 'tb-neungyul-2-l2::0' in arrange FSRS cards, got keys: {list(cards.keys())}",
        )
