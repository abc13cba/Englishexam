"""Tier 3 Cross-Feature Pairwise Tests — Content Banks, App Integration & Mobile UX (T3-01..05, T3-11..13)."""

from __future__ import annotations

import json
import re
from typing import Any

from tests.e2e import REPO_ROOT
from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    VIEWPORT_MOBILE_360,
    assert_cobalt_theme,
    assert_dock_within_viewport,
    assert_min_tap_targets,
    assert_no_horizontal_overflow,
    assert_no_select_elements,
    assert_two_column_lr,
    assert_viewport_health,
    enter_app_as_guest,
    measure_recall_cls,
    open_vocab_modal,
)
from tests.e2e.tier3 import (
    RE_CORRUPT_SUBHEADING,
    RE_HANGUL,
    RE_LEGACY_TITLE_JUDGEMENT,
    RE_TITLE_CLAIM,
    RE_TRAP_KEYWORDS,
    answer_title_claim_question,
    assert_recall_cls_zero,
    complete_tutorial_5_steps,
    complete_vocab_transform_once,
    enter_recall_mode,
    exit_recall_mode,
    nav_to,
    read_local_storage,
    reveal_and_rate_recall,
    select_passage_pill,
    select_practice_section,
    select_practice_tab,
    select_source,
    wait_for_tutorial_dialog,
)


class TestTier3PairwiseContentAndUI(E2ETestCase):
    """8 cross-feature pairwise tests covering Content Banks (F-01..06), App Integration (F-07), and UX (F-09, F-10)."""

    def test_t3_01_grade5_keyword_eligible_in_vocab_transform_at_grade1(self) -> None:
        """T3-01 (F-02 x F-04): Grade-5 isKeyword=true expressions stay eligible in Vocab Transform even at userGrade=1."""
        runner = self.node_runner()
        probe = r"""
import { mock2026SepG2Passages } from './src/content/mock2026SepG2.ts';
import { textbookNeungyul2Passages } from './src/content/textbookNeungyul2.ts';
import { isTransformEligible } from './src/lib/fsrsPipelines.ts';
import { allVocabTransforms } from './src/content/generated/index.ts';

function inspect(passages, label) {
  let total = 0;
  let g5Keywords = [];
  let g5NonKeywords = [];
  let missingGrade = 0;
  let missingFromBank = [];
  let invalidElig = [];

  for (const p of passages) {
    for (let si = 0; si < p.sentences.length; si++) {
      for (const f of p.sentences[si].focus) {
        total++;
        if (typeof f.grade !== 'number' || f.grade < 1 || f.grade > 5) {
          missingGrade++;
          continue;
        }
        const key = `${p.id}:${si}:${f.phrase}`;
        if (f.grade === 5 && f.isKeyword === true) {
          g5Keywords.push(key);
          if (!isTransformEligible(f, 1)) {
            invalidElig.push({ key, expected: true, actual: false });
          }
          const entry = allVocabTransforms[key];
          if (!entry || entry.syn.length < 3 || entry.ant.length < 3 || entry.skew.length < 3) {
            missingFromBank.push(key);
          }
        } else if (f.grade === 5 && !f.isKeyword) {
          g5NonKeywords.push(key);
          if (isTransformEligible(f, 1) || isTransformEligible(f, 4)) {
            invalidElig.push({ key, expected: false, actual: true });
          }
          if (!isTransformEligible(f, 5)) {
            invalidElig.push({ key, expected: true, actual: false });
          }
        }
      }
    }
  }
  return {
    label,
    total,
    missingGrade,
    g5KeywordCount: g5Keywords.length,
    g5KeywordSample: g5Keywords.slice(0, 5),
    g5NonKeywordCount: g5NonKeywords.length,
    missingFromBank,
    invalidElig,
  };
}

const out = {
  mock: inspect(mock2026SepG2Passages, 'mock'),
  textbook: inspect(textbookNeungyul2Passages, 'textbook'),
};
console.log('__READON_E2E_JSON__:' + JSON.stringify(out));
"""
        res = runner.eval_ts(probe)
        self.assertEqual(
            res.returncode,
            0,
            f"T3-01 CLI probe failed (likely missing src/content/generated/index.ts or F-02/F-04 contract error):\n{res.stderr}",
        )
        data = res.json_data
        self.assertIsInstance(data, dict, f"Expected JSON from CLI probe, got stdout={res.stdout!r}")

        for src_key in ("mock", "textbook"):
            part = data[src_key]
            self.assertEqual(part["missingGrade"], 0, f"{src_key}: found focus units without explicit grade 1..5")
            self.assertGreaterEqual(
                part["g5KeywordCount"],
                1,
                f"{src_key}: must contain at least 1 grade-5 isKeyword=true expression for union-rule coverage",
            )
            self.assertGreaterEqual(
                part["g5NonKeywordCount"],
                1,
                f"{src_key}: must contain at least 1 non-keyword grade-5 expression to verify exclusion at userGrade=1",
            )
            self.assertEqual(
                part["invalidElig"],
                [],
                f"{src_key}: isTransformEligible violated union rule (grade <= max(4, userGrade) || isKeyword): {part['invalidElig']}",
            )
            self.assertEqual(
                part["missingFromBank"],
                [],
                f"{src_key}: grade-5 isKeyword expressions missing 3x3x3 entries in allVocabTransforms: {part['missingFromBank']}",
            )

        # UI pair verification: set userGrade = 1 and confirm Vocab Transform renders & grades cleanly on Textbook
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)
        nav_to(page, "지문")
        dlg = open_vocab_modal(page)
        dlg.get_by_role("button", name="1등급").first.click()
        page.wait_for_timeout(150)
        dlg.get_by_role("button", name="닫기").first.click()
        dlg.wait_for(state="hidden", timeout=4000)

        nav_to(page, "유형연습")
        select_source(page, "교과서")
        select_practice_tab(page, "어휘 변형")
        select_practice_section(page, re.compile(r"Science Is for Everyone"))
        result = complete_vocab_transform_once(page, select_count=1)
        self.assertGreaterEqual(result["token_count"], 1, "Expected >=1 eligible vocab transform token at userGrade=1.")
        self.assertGreaterEqual(result["item_count"], 1, "Expected >=1 graded breakdown row in .vlist.")

    def test_t3_02_vocab_transform_ui_draws_generated_pool_mock_and_textbook(self) -> None:
        """T3-02 (F-04 x F-07): Vocab Transform UI draws varied generated 3x3x3 candidates across Mock & Textbook."""
        # Confirm generated bank exists first so failures clearly identify F-04 vs F-07
        gen_index = REPO_ROOT / "src" / "content" / "generated" / "index.ts"
        self.assertTrue(
            gen_index.is_file(),
            f"Generated bank barrel {gen_index} does not exist yet (F-04 prerequisite for T3-02).",
        )

        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)
        nav_to(page, "유형연습")
        select_source(page, "모의고사")
        select_practice_tab(page, "어휘 변형")
        select_practice_section(page, "18번")

        seen_mock_sets: list[tuple[str, ...]] = []
        for round_idx in range(3):
            res = complete_vocab_transform_once(page, select_count=1)
            # 18번 has 10 sentences -> 1-per-sentence rule means <= 10 tokens
            self.assertLessEqual(
                res["token_count"],
                10,
                f"Mock 18번 has 10 sentences; 1-per-sentence rule violated with {res['token_count']} tokens.",
            )
            seen_mock_sets.append(tuple(res["shown_words"]))
            if round_idx < 2:
                retry_btn = page.get_by_role("button", name=re.compile(r"같은\s*지문\s*새\s*변형"))
                retry_btn.first.wait_for(state="visible", timeout=5000)
                retry_btn.first.click()
                page.wait_for_timeout(200)

        self.assertGreaterEqual(
            len(set(seen_mock_sets)),
            2,
            f"Expected varied candidate combinations across 3 rounds from 3x3x3 pool, got identical rounds: {seen_mock_sets}",
        )

        # Switch to Textbook and verify all 7 subheading pills (no <select>) + 1-per-sentence on 2과-Science Is for Everyone
        select_source(page, "교과서")
        assert_no_select_elements(page, label="T3-02 Textbook Vocab Transform")
        sec_tablist = page.get_by_role("tablist", name=re.compile(r"소제목\s*선택"))
        sec_tablist.first.wait_for(state="visible", timeout=5000)
        sec_buttons = sec_tablist.locator("button")
        # '전체' + 7 subheadings = 8 pills
        self.assertGreaterEqual(
            sec_buttons.count(),
            8,
            f"Expected '전체' + 7 textbook subheading pills (>=8), got {sec_buttons.count()}.",
        )

        select_practice_section(page, re.compile(r"Science Is for Everyone"))
        tb_res1 = complete_vocab_transform_once(page, select_count=1)
        self.assertLessEqual(
            tb_res1["token_count"],
            6,
            f"Textbook '2과 · Science Is for Everyone' has 6 sentences; got {tb_res1['token_count']} tokens.",
        )
        tb_retry = page.get_by_role("button", name=re.compile(r"같은\s*소제목\s*새\s*변형"))
        tb_retry.first.wait_for(state="visible", timeout=5000)
        tb_retry.first.click()
        page.wait_for_timeout(200)
        tb_res2 = complete_vocab_transform_once(page, select_count=0)
        self.assertGreaterEqual(tb_res2["item_count"], 1, "Expected graded .vitem rows on textbook retry round.")

        # Verify vocab-transform FSRS recorded both mock and textbook sections
        storage = read_local_storage(page)
        vt_entries = [v for k, v in storage.items() if "vocab-transform" in k]
        self.assertTrue(vt_entries, f"Expected vocab-transform FSRS entry in localStorage, keys={list(storage.keys())}")
        merged_cards: dict[str, Any] = {}
        for raw in vt_entries:
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, dict) and isinstance(parsed.get("cards"), dict):
                    merged_cards.update(parsed["cards"])
            except ValueError:
                continue
        self.assertIn(
            "mock-2026-09-18",
            merged_cards,
            f"Expected mock-2026-09-18 recorded in vocab-transform FSRS, got keys={list(merged_cards.keys())}",
        )
        self.assertIn(
            "tb-neungyul-2-l2::0",
            merged_cards,
            f"Expected tb-neungyul-2-l2::0 recorded in vocab-transform FSRS, got keys={list(merged_cards.keys())}",
        )

    def test_t3_03_title_claim_unseen_rotation_and_korean_trap_reasons(self) -> None:
        """T3-03 (F-05 x F-07): 제목·주장 rotates unseen items, persists seenTitleIds, and reveals Korean trap reasons."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)
        nav_to(page, "유형연습")
        select_source(page, "모의고사")
        select_practice_tab(page, RE_TITLE_CLAIM)

        seen_question_signatures: list[tuple[str, tuple[str, ...]]] = []
        for idx in range(3):
            info = answer_title_claim_question(page, lang="en" if idx == 0 else None, choice_index=0)
            after_text = info["after_text"]
            self.assertRegex(
                after_text,
                RE_TRAP_KEYWORDS,
                f"Round {idx + 1}: 제목·주장 post-answer view must display Korean trap/reason explanations (F-05/F-07). "
                f"Text snippet: {after_text[:400]!r}",
            )
            # Check that individual options or an explanation block contain Korean reason text (not just English choices)
            opt_texts_after = [
                page.locator(".ttl-opts .opt, .opt-list .opt").nth(i).inner_text()
                for i in range(page.locator(".ttl-opts .opt, .opt-list .opt").count())
            ]
            has_korean_in_explanations = any(RE_HANGUL.search(t) for t in opt_texts_after) or bool(
                page.locator(".reason, .trap-reason, .explain, .ttl-explain, .qexplain").count()
            )
            self.assertTrue(
                has_korean_in_explanations,
                f"Round {idx + 1}: Expected per-option Korean trap reasons after answering EN 제목·주장. "
                f"Options text: {opt_texts_after}",
            )

            sig = (info["excerpt"][:80], tuple(info["options"]))
            seen_question_signatures.append(sig)

            if idx < 2:
                page.get_by_role("button", name=re.compile(r"다음\s*문제")).first.click()
                page.wait_for_timeout(200)

        self.assertEqual(
            len(set(seen_question_signatures)),
            3,
            "3 consecutive Mock EN 제목·주장 rounds must rotate unseen items without immediate repetition.",
        )

        # Verify seenTitleIds persisted in localStorage with >= 3 distinct IDs
        storage = read_local_storage(page)
        seen_ids: list[str] = []
        for k, raw in storage.items():
            if "seen" in k.lower() and "title" in k.lower():
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, list):
                        seen_ids.extend(str(x) for x in parsed)
                except ValueError:
                    pass
            elif "user-state" in k.lower() or "state" in k.lower():
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, dict) and isinstance(parsed.get("seenTitleIds"), list):
                        seen_ids.extend(str(x) for x in parsed["seenTitleIds"])
                except ValueError:
                    pass

        unique_seen = set(seen_ids)
        self.assertGreaterEqual(
            len(unique_seen),
            3,
            f"Expected >= 3 distinct TitleQuestion IDs persisted in seenTitleIds after 3 EN rounds; "
            f"found {unique_seen} across keys {list(storage.keys())}",
        )

        # Verify KO tab works independently with Hangul choices + Korean trap reasons
        ko_info = answer_title_claim_question(page, lang="ko", choice_index=0)
        self.assertTrue(
            all(RE_HANGUL.search(opt) for opt in ko_info["options"]),
            f"All 5 KO 제목·주장 choices must contain Hangul: {ko_info['options']}",
        )
        self.assertRegex(
            ko_info["after_text"],
            RE_TRAP_KEYWORDS,
            "KO 제목·주장 post-answer view must display Korean trap explanations.",
        )

    def test_t3_04_level_test_grade_change_preserves_fsrs_and_daily_new_cap(self) -> None:
        """T3-04 (F-06 x F-07): Adaptive Level Test grade change preserves FSRS history & enforces DAILY_NEW_CAP=15."""
        # Load answer key from curated levelTestBank via NodeRunner so we can answer all 10 questions accurately
        runner = self.node_runner()
        bank_res = runner.eval_ts(
            """
import { levelTestBank } from './src/content/generated/index.ts';
const map = {};
for (const q of levelTestBank) map[q.phrase] = q.answer;
console.log('__READON_E2E_JSON__:' + JSON.stringify({ count: levelTestBank.length, map }));
"""
        )
        self.assertEqual(
            bank_res.returncode,
            0,
            f"T3-04 requires curated levelTestBank (F-06) exported from src/content/generated/index.ts:\n{bank_res.stderr}",
        )
        answer_map: dict[str, str] = bank_res.json_data["map"]
        self.assertEqual(bank_res.json_data["count"], 100, "levelTestBank must have exactly 100 curated items.")

        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)
        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")

        # Step 1: Set grade to 3등급 and rate 2 cards in 체화 (해석)
        dlg = open_vocab_modal(page)
        dlg.get_by_role("button", name="3등급").first.click()
        page.wait_for_timeout(150)
        dlg.get_by_role("button", name="닫기").first.click()
        dlg.wait_for(state="hidden", timeout=4000)

        enter_recall_mode(page, style="meaning")
        reveal_and_rate_recall(page, rating="보통")
        reveal_and_rate_recall(page, rating="보통")
        exit_recall_mode(page)

        storage_g3 = read_local_storage(page)
        g3_cards = self._extract_local_fsrs_cards(storage_g3, "recall-meaning", "mock-2026-09-18")
        self.assertGreaterEqual(
            len(g3_cards),
            2,
            f"Expected >= 2 rated FSRS cards in recall-meaning for mock-2026-09-18 at Grade 3, got {g3_cards}",
        )
        rated_card_ids = set(g3_cards.keys())

        # Step 2: Run 10-question Level Test answering all 10 accurately -> converges to 1등급 -> apply
        dlg = open_vocab_modal(page)
        dlg.get_by_role("tab", name=re.compile(r"수준\s*테스트")).or_(
            dlg.get_by_role("button", name=re.compile(r"수준\s*테스트"))
        ).first.click()
        page.wait_for_timeout(200)

        for q_num in range(1, 11):
            dlg_text = dlg.inner_text()
            self.assertIn(f"{q_num} / 10", dlg_text, f"Expected '문항 {q_num} / 10' in Level Test, got: {dlg_text[:200]}")
            word = dlg.locator(".ltest-word").first.inner_text().strip()
            expected_ans = answer_map.get(word)
            self.assertIsNotNone(
                expected_ans,
                f"Displayed Level Test word {word!r} is NOT from curated 100-item levelTestBank (F-06/F-07 integration missing).",
            )
            opt_btn = dlg.get_by_role("button", name=expected_ans, exact=True)
            if opt_btn.count() == 0:
                opt_btn = dlg.locator("button", has_text=expected_ans)
            self.assertGreater(
                opt_btn.count(),
                0,
                f"Expected answer button {expected_ans!r} for word {word!r} in Level Test modal.",
            )
            opt_btn.first.click()
            page.wait_for_timeout(120)

        done_text = dlg.inner_text()
        self.assertIn("진단 완료", done_text, f"Expected '진단 완료' after 10 Level Test answers: {done_text[:250]}")
        apply_btn = dlg.get_by_role("button", name=re.compile(r"1등급\s*적용"))
        self.assertGreater(
            apply_btn.count(),
            0,
            f"10/10 correct answers must recommend 1등급 ('1등급 적용하기'), got: {done_text[:250]}",
        )
        apply_btn.first.click()
        page.wait_for_timeout(200)

        # Verify FSRS records were NOT deleted when upgrading to 1등급
        storage_g1 = read_local_storage(page)
        g1_cards = self._extract_local_fsrs_cards(storage_g1, "recall-meaning", "mock-2026-09-18")
        self.assertTrue(
            rated_card_ids.issubset(set(g1_cards.keys())),
            f"Upgrading to 1등급 must preserve existing FSRS cards! Lost: {rated_card_ids - set(g1_cards.keys())}",
        )

        # Step 3: Downgrade to 5등급 and verify FSRS cards keep reps>=1 & daily new counter caps at / 15
        dlg.get_by_role("button", name="5등급").first.click()
        page.wait_for_timeout(200)
        modal_text_g5 = dlg.inner_text()
        self.assertRegex(
            modal_text_g5,
            r"오늘\s*신규\s*유입\s*\d+\s*/\s*15",
            f"Expected daily new cap indicator ('오늘 신규 유입 X / 15') in VocabManagerModal: {modal_text_g5[:300]}",
        )
        m = re.search(r"오늘\s*신규\s*유입\s*(\d+)\s*/\s*15", modal_text_g5)
        self.assertIsNotNone(m)
        self.assertLessEqual(int(m.group(1)), 15, "Daily new inflow must never exceed DAILY_NEW_CAP = 15.")

        storage_g5 = read_local_storage(page)
        g5_cards = self._extract_local_fsrs_cards(storage_g5, "recall-meaning", "mock-2026-09-18")
        for cid in rated_card_ids:
            self.assertIn(cid, g5_cards, f"Card {cid} disappeared after grade round-trip 3 -> 1 -> 5.")
            self.assertGreaterEqual(
                int(g5_cards[cid].get("reps", 0)),
                1,
                f"Card {cid} lost FSRS reps after grade round-trip 3 -> 1 -> 5: {g5_cards[cid]}",
            )

    def test_t3_05_title_claim_rename_coexists_with_subheading_and_fsrs_keys(self) -> None:
        """T3-05 (F-01 x F-07): 제목·주장 UI rename coexists cleanly with 소제목 labels & title-en/title-ko FSRS keys."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        # Home view checks
        home_text = page.locator("body").inner_text()
        self.assertRegex(home_text, RE_TITLE_CLAIM, "Home screen must display '제목·주장' (F-01).")
        self.assertNotRegex(home_text, RE_LEGACY_TITLE_JUDGEMENT, "Home screen must not contain legacy '제목 판단'.")
        self.assertNotRegex(home_text, RE_CORRUPT_SUBHEADING, "Home screen must not corrupt '소제목' into '소제목·주장'.")
        self.assertIn("소제목", home_text, "Home screen must preserve '소제목' copy.")

        # Practice -> 제목·주장 checks (EN + KO)
        nav_to(page, "유형연습")
        select_source(page, "모의고사")
        select_practice_tab(page, RE_TITLE_CLAIM)

        h2_text = page.locator("h2").first.inner_text()
        self.assertRegex(h2_text, RE_TITLE_CLAIM, f"제목·주장 heading h2 must include '제목·주장', got {h2_text!r}")
        lang_tablist = page.get_by_role("tablist", name=RE_TITLE_CLAIM)
        self.assertGreater(
            lang_tablist.count(),
            0,
            "Language subtab tablist aria-label must be updated to include '제목·주장' (e.g. '제목·주장 언어').",
        )

        # Answer 1 EN and 1 KO question
        answer_title_claim_question(page, lang="en", choice_index=0)
        answer_title_claim_question(page, lang="ko", choice_index=0)

        storage = read_local_storage(page)
        en_keys = [k for k in storage if "readon-fsrs:title-en" in k]
        ko_keys = [k for k in storage if "readon-fsrs:title-ko" in k]
        self.assertTrue(en_keys, f"Expected FSRS key 'readon-fsrs:title-en:*' preserved, keys={list(storage.keys())}")
        self.assertTrue(ko_keys, f"Expected FSRS key 'readon-fsrs:title-ko:*' preserved, keys={list(storage.keys())}")

        # Verify Textbook 소제목 ARIA & button labels are intact
        select_source(page, "교과서")
        select_practice_tab(page, "어휘 변형")
        sec_tablist = page.get_by_role("tablist", name=re.compile(r"소제목\s*선택"))
        self.assertGreater(sec_tablist.count(), 0, "Textbook section picker aria-label must preserve '소제목 선택'.")
        body_text = page.locator("body").inner_text()
        self.assertNotRegex(body_text, RE_CORRUPT_SUBHEADING, "Textbook Practice view corrupted '소제목'.")
        self.assertNotRegex(body_text, RE_LEGACY_TITLE_JUDGEMENT, "Practice view leaked legacy '제목 판단'.")

    def test_t3_11_tutorial_modal_mobile_bottom_sheet_ergonomics_360(self) -> None:
        """T3-11 (F-09 x F-10): TutorialModal mobile bottom-sheet fits 360x740 cleanly with >=44px targets & clean dismiss."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=False)

        dlg = wait_for_tutorial_dialog(page, timeout_ms=5000)
        assert_cobalt_theme(page, label="T3-11 Tutorial 360px")
        assert_no_select_elements(page, label="T3-11 Tutorial 360px")
        assert_no_horizontal_overflow(page, label="T3-11 Tutorial 360px Step 1")

        # Bounding box inside 360x740 viewport
        box = dlg.bounding_box()
        self.assertIsNotNone(box, "TutorialModal dialog has no bounding box.")
        assert box is not None
        self.assertGreaterEqual(box["x"], -1.0, f"TutorialModal left edge clipped: {box}")
        self.assertLessEqual(box["x"] + box["width"], 361.0, f"TutorialModal exceeds 360px width: {box}")
        self.assertLessEqual(box["y"] + box["height"], 741.0, f"TutorialModal exceeds 740px height: {box}")

        # Primary interactive buttons inside tutorial dialog must meet >=44px tap target and stay inside [0..360]
        action_btns = dlg.get_by_role("button", name=re.compile(r"다음|이전|건너뛰기|시작하기|완료|닫기"))
        assert_min_tap_targets(page, action_btns, min_px=44.0, label="T3-11 Tutorial buttons 360px")

        for step in range(1, 5):
            assert_no_horizontal_overflow(page, label=f"T3-11 Tutorial 360px Step {step}")
            next_btn = dlg.get_by_role("button", name=re.compile(r"다음")).first
            nbox = next_btn.bounding_box()
            self.assertIsNotNone(nbox)
            assert nbox is not None
            self.assertGreaterEqual(nbox["x"], 0.0)
            self.assertLessEqual(nbox["x"] + nbox["width"], 360.5)
            next_btn.click()
            page.wait_for_timeout(150)

        assert_no_horizontal_overflow(page, label="T3-11 Tutorial 360px Step 5")
        finish_btn = dlg.get_by_role("button", name=re.compile(r"시작하기|완료|닫기")).first
        assert_min_tap_targets(page, finish_btn, min_px=44.0, label="T3-11 Tutorial Finish CTA")
        finish_btn.click()
        dlg.wait_for(state="hidden", timeout=4000)

        # Verify no lingering backdrop blocks interaction with main navigation
        nav_to(page, "지문")
        self.assertTrue(
            page.locator(".sheet").first.is_visible(),
            "After dismissing TutorialModal, clicking '지문' must navigate cleanly without a stuck backdrop.",
        )

    def test_t3_12_recall_mode_reveal_rating_autoscroll_cls_360(self) -> None:
        """T3-12 (F-07 x F-10): 체화 mode (해석 & 빈칸) at 360x740 keeps 2-col .sheet.lr, 0px CLS, auto-scroll & unclipped dock."""
        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        enter_app_as_guest(page, self.base_url)

        # Mock 18번 at 360x740
        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")
        assert_viewport_health(page, label="T3-12 Mock Reading 360px")
        assert_two_column_lr(page, label="T3-12 Mock Reading 360px")

        # Enter 체화 (해석)
        enter_recall_mode(page, style="meaning")
        assert_viewport_health(page, label="T3-12 Mock Recall Meaning Pre-Reveal 360px")
        assert_two_column_lr(page, label="T3-12 Mock Recall Meaning 360px")

        # Verify active sentence is scrolled into viewport
        active_in_view = page.evaluate(
            """() => {
                const active = document.querySelector('.active-sent, .is-active, [data-active="true"], .pair-row.on, .sent.on, .m.active, .blank.active')
                    || document.querySelector('[data-sidx]');
                if (!active) return null;
                const r = active.getBoundingClientRect();
                return { top: r.top, bottom: r.bottom, vh: window.innerHeight };
            }"""
        )
        self.assertIsNotNone(active_in_view)
        assert active_in_view is not None
        self.assertLess(
            active_in_view["top"],
            active_in_view["vh"],
            f"Active recall sentence should be scrolled into viewport on 360x740: {active_in_view}",
        )

        # Measure CLS on 정답 보기 in 해석 mode
        dock = page.locator(".dock").first
        cls_meaning = measure_recall_cls(
            page,
            lambda: dock.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_meaning, label="T3-12 Mock Meaning 360px")
        assert_viewport_health(page, label="T3-12 Mock Recall Meaning Rating Dock 360px")

        # All 4 rating buttons must be visible & unclipped within 360px
        for rating_label in ("다시", "어려움", "보통", "쉬움"):
            rbtn = dock.get_by_role("button", name=re.compile(rating_label)).first
            self.assertTrue(rbtn.is_visible(), f"Rating button {rating_label!r} not visible on 360x740.")
            rbox = rbtn.bounding_box()
            self.assertIsNotNone(rbox)
            assert rbox is not None
            self.assertGreaterEqual(rbox["x"], -1.0, f"Rating button {rating_label!r} clipped on left: {rbox}")
            self.assertLessEqual(rbox["x"] + rbox["width"], 361.0, f"Rating button {rating_label!r} clipped on right: {rbox}")

        dock.get_by_role("button", name=re.compile(r"보통")).first.click()
        page.wait_for_timeout(200)

        # Switch to 빈칸 (cloze) and measure CLS on reveal
        enter_recall_mode(page, style="cloze")
        assert_viewport_health(page, label="T3-12 Mock Recall Cloze Pre-Reveal 360px")
        cls_cloze = measure_recall_cls(
            page,
            lambda: dock.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_cloze, label="T3-12 Mock Cloze 360px")
        assert_dock_within_viewport(page, label="T3-12 Mock Recall Cloze Rating Dock 360px")
        dock.get_by_role("button", name=re.compile(r"보통")).first.click()
        page.wait_for_timeout(180)
        exit_recall_mode(page)

        # Textbook 2과 (60 sentences) at 360x740
        select_source(page, "교과서")
        select_passage_pill(page, "2과")
        assert_two_column_lr(page, label="T3-12 Textbook 2과 Reading 360px")
        enter_recall_mode(page, style="meaning")
        assert_viewport_health(page, label="T3-12 Textbook 2과 Recall 360px")
        cls_tb = measure_recall_cls(
            page,
            lambda: page.locator(".dock").first.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_tb, label="T3-12 Textbook 2과 Meaning 360px")

    def test_t3_13_end_to_end_content_pipeline_qa_gate_integrity(self) -> None:
        """T3-13 (F-03 x F-04/05/06): scripts/validate-banks.mts passes with 0 errors and all 3 banks satisfy exact totals."""
        qa_script = REPO_ROOT / "scripts" / "validate-banks.mts"
        self.assertTrue(
            qa_script.is_file(),
            f"QA Gate script {qa_script} is missing (F-03 requirement).",
        )

        runner = self.node_runner()
        qa_res = runner.run_ts_file(qa_script, timeout=60.0)
        self.assertEqual(
            qa_res.returncode,
            0,
            f"scripts/validate-banks.mts exited with code {qa_res.returncode}.\n"
            f"--- stdout ---\n{qa_res.stdout[-1500:]}\n--- stderr ---\n{qa_res.stderr[-1500:]}",
        )

        # Cross-verify all 3 generated banks together against both source corpora
        audit_script = r"""
import { mock2026SepG2Passages } from './src/content/mock2026SepG2.ts';
import { textbookNeungyul2Passages } from './src/content/textbookNeungyul2.ts';
import {
  vocabTransformsMock,
  vocabTransformsTextbook,
  allVocabTransforms,
  titleBankMock,
  titleBankTextbook,
  allTitleQuestions,
  levelTestBank,
} from './src/content/generated/index.ts';

const allPassages = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];
let focusCount = 0;
let missingVocab = 0;
for (const p of allPassages) {
  for (let si = 0; si < p.sentences.length; si++) {
    for (const f of p.sentences[si].focus) {
      focusCount++;
      const k = `${p.id}:${si}:${f.phrase}`;
      const e = allVocabTransforms[k];
      if (!e || e.syn.length < 3 || e.ant.length < 3 || e.skew.length < 3) missingVocab++;
    }
  }
}

let totalCandidates = 0;
const skewCounts = new Map();
for (const e of Object.values(allVocabTransforms)) {
  totalCandidates += e.syn.length + e.ant.length + e.skew.length;
  for (const w of e.skew) {
    const norm = w.trim().toLowerCase();
    skewCounts.set(norm, (skewCounts.get(norm) || 0) + 1);
  }
}
const maxSkewReuse = Math.max(0, ...skewCounts.values());

const gradeCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
for (const q of levelTestBank) gradeCounts[q.grade] = (gradeCounts[q.grade] || 0) + 1;

console.log('__READON_E2E_JSON__:' + JSON.stringify({
  focusCount,
  missingVocab,
  mockVocabEntries: Object.keys(vocabTransformsMock).length,
  tbVocabEntries: Object.keys(vocabTransformsTextbook).length,
  totalCandidates,
  maxSkewReuse,
  titleMockCount: titleBankMock.length,
  titleTbCount: titleBankTextbook.length,
  titleAllCount: allTitleQuestions.length,
  levelTestCount: levelTestBank.length,
  gradeCounts,
}));
"""
        audit = runner.eval_ts(audit_script, timeout=45.0)
        self.assertEqual(
            audit.returncode,
            0,
            f"Combined content pipeline audit failed:\n{audit.stderr}",
        )
        d = audit.json_data
        self.assertEqual(d["missingVocab"], 0, f"Some focus units are missing valid 3x3x3 vocab entries: {d}")
        self.assertGreaterEqual(d["mockVocabEntries"], 229)
        self.assertGreaterEqual(d["tbVocabEntries"], 110)
        self.assertGreaterEqual(d["totalCandidates"], 3051, f"Expected >= 3051 vocab candidates, got {d['totalCandidates']}")
        self.assertLessEqual(d["maxSkewReuse"], 4, f"Global skew reuse exceeded cap 4: max={d['maxSkewReuse']}")
        self.assertEqual(d["titleMockCount"], 210, "Mock 제목·주장 bank must have exact 210 items (21 x 10).")
        self.assertEqual(d["titleTbCount"], 8, "Textbook 제목·주장 bank must have exact 8 items (2 x 4, exact 4:10 ratio).")
        self.assertEqual(d["titleAllCount"], 218, "Combined allTitleQuestions must have exact 218 items.")
        self.assertEqual(d["levelTestCount"], 100, "levelTestBank must have exact 100 items.")
        for g in ("1", "2", "3", "4", "5"):
            self.assertEqual(d["gradeCounts"].get(g), 20, f"Grade {g} level test count must be 20: {d['gradeCounts']}")

    @staticmethod
    def _extract_local_fsrs_cards(storage: dict[str, str], pipeline: str, scope_id: str) -> dict[str, Any]:
        cards: dict[str, Any] = {}
        for k, raw in storage.items():
            if f"readon-fsrs:{pipeline}" in k and scope_id in k:
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, dict) and isinstance(parsed.get("cards"), dict):
                        cards.update(parsed["cards"])
                except ValueError:
                    pass
        return cards
