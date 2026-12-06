"""Tier 1 E2E Tests: F-01 (제목·주장 Rename & Ratio), F-02 (Focus Enrichment), F-03 (QA Gate).

Covers 15 isolated happy-path tests:
- T1-F01-01..05 (F-01)
- T1-F02-01..05 (F-02)
- T1-F03-01..05 (F-03)
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from playwright.sync_api import Locator, Page

from tests.e2e import REPO_ROOT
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


def _eval_corpus_json(runner: NodeRunner, body: str) -> Any:
    script = f"""
const SENTINEL = {json.dumps(NodeRunner.JSON_SENTINEL)};
try {{
  const mockMod = await import('./src/content/mock2026SepG2.ts');
  const tbMod = await import('./src/content/textbookNeungyul2.ts');
  const mockPassages = mockMod.mock2026SepG2Passages;
  const textbookPassages = tbMod.textbookNeungyul2Passages;
  {body}
}} catch (err) {{
  console.log(SENTINEL + JSON.stringify({{ __importError: String(err && err.stack ? err.stack : err) }}));
  process.exit(0);
}}
"""
    res = runner.eval_ts(script, timeout=30.0)
    if res.returncode != 0 or not isinstance(res.json_data, dict):
        raise AssertionError(
            f"Node evaluation of source passages failed (rc={res.returncode}).\n"
            f"stdout={res.stdout[:800]}\nstderr={res.stderr[:800]}"
        )
    if "__importError" in res.json_data:
        raise AssertionError(f"Failed to import source passage modules: {res.json_data['__importError']}")
    return res.json_data


class TestTier1F01DocsAndRename(E2ETestCase):
    """F-01: Docs & UI Rename (제목 -> 제목·주장) + 4:10 Ratio Spec (T1-F01-01..05)."""

    def test_t1_f01_01_home_practice_card_displays_title_claim(self) -> None:
        """T1-F01-01: Home practice card displays '제목·주장' and zero '제목 판단'."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        home_prac = page.locator(".t-prac")
        if home_prac.count() > 0 and home_prac.first.is_visible():
            container = home_prac.first
        else:
            container = page.locator("main").first

        title_claim_btn = container.get_by_role("button", name=re.compile(r"제목·주장"))
        self.assertGreater(
            title_claim_btn.count(),
            0,
            "Home practice card must display a button containing '제목·주장' (F-01 rename requirement).",
        )
        self.assertTrue(title_claim_btn.first.is_visible(), "Home '제목·주장' button must be visible.")

        card_text = container.inner_text()
        self.assertNotIn(
            "제목 판단",
            card_text,
            f"Legacy label '제목 판단' must not appear on Home practice card. Found text: {card_text!r}",
        )

    def test_t1_f01_02_practice_tab_bar_displays_title_claim(self) -> None:
        """T1-F01-02: Practice tab bar displays '제목·주장' (not '제목 판단') and opens panel."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        tablist = page.get_by_role("tablist", name="유형 선택")
        tablist.wait_for(state="visible", timeout=8000)

        tab_text = tablist.inner_text()
        self.assertNotIn(
            "제목 판단",
            tab_text,
            f"Practice tab bar must not contain legacy '제목 판단'. Actual tablist text: {tab_text!r}",
        )

        title_tab = _practice_tab(page, re.compile(r"제목·주장"))
        self.assertGreater(
            title_tab.count(),
            0,
            f"Practice tab bar ('유형 선택') must include '제목·주장' tab. Actual text: {tab_text!r}",
        )
        title_tab.first.click()

        heading = page.locator("h2").filter(has_text="제목·주장")
        heading.first.wait_for(state="visible", timeout=8000)
        self.assertTrue(heading.first.is_visible(), "Clicking '제목·주장' tab must open the 제목·주장 panel.")

    def test_t1_f01_03_title_claim_heading_and_lang_aria_labels(self) -> None:
        """T1-F01-03: Heading & EN/KO ARIA labels reflect '제목·주장' and switch language cleanly."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        title_tab = _practice_tab(page, re.compile(r"제목·주장"))
        self.assertGreater(
            title_tab.count(),
            0,
            "Practice tab bar must have a '제목·주장' tab before checking heading and language labels.",
        )
        title_tab.first.click()

        h2_text = page.locator("h2").first.inner_text(timeout=5000).strip()
        self.assertIn(
            "제목·주장",
            h2_text,
            f"제목·주장 question heading <h2> must include '제목·주장', got {h2_text!r}",
        )
        self.assertNotIn("이 지문에 맞는 제목은?", h2_text, "Legacy heading '이 지문에 맞는 제목은?' must be replaced.")

        lang_tablist = page.locator('[role="tablist"][aria-label*="제목·주장"]')
        self.assertGreater(
            lang_tablist.count(),
            0,
            "Language subtab container must have role='tablist' with aria-label containing '제목·주장' "
            "(e.g. '제목·주장 언어', not legacy '제목 언어').",
        )
        lang_tablist.first.wait_for(state="visible", timeout=5000)

        en_tab = lang_tablist.first.get_by_role("tab", name=re.compile(r"영어")).or_(
            lang_tablist.first.get_by_role("button", name=re.compile(r"영어"))
        )
        ko_tab = lang_tablist.first.get_by_role("tab", name=re.compile(r"한글|한국어")).or_(
            lang_tablist.first.get_by_role("button", name=re.compile(r"한글|한국어"))
        )
        self.assertGreater(en_tab.count(), 0, "EN language subtab not found in 제목·주장 language tablist.")
        self.assertGreater(ko_tab.count(), 0, "KO language subtab not found in 제목·주장 language tablist.")

        en_label = en_tab.first.inner_text().strip()
        ko_label = ko_tab.first.inner_text().strip()
        self.assertNotEqual(en_label, "영어 제목", "EN tab label must be updated from legacy '영어 제목'.")
        self.assertNotEqual(ko_label, "한글 제목", "KO tab label must be updated from legacy '한글 제목'.")

        # Switch to KO and verify Hangul options render
        ko_tab.first.click()
        page.wait_for_timeout(150)
        opts_ko = page.locator(".ttl-opts .opt, .opt-list .opt")
        self.assertEqual(opts_ko.count(), 5, f"Expected 5 KO 제목·주장 options, found {opts_ko.count()}.")
        ko_joined = " ".join(opts_ko.all_inner_texts())
        self.assertRegex(ko_joined, r"[가-힣]", f"KO 제목·주장 options must contain Hangul: {ko_joined!r}")

        # Switch back to EN and verify English options render
        en_tab.first.click()
        page.wait_for_timeout(150)
        opts_en = page.locator(".ttl-opts .opt, .opt-list .opt")
        self.assertEqual(opts_en.count(), 5, f"Expected 5 EN 제목·주장 options, found {opts_en.count()}.")
        en_joined = " ".join(opts_en.all_inner_texts())
        self.assertRegex(en_joined, r"[A-Za-z]{4,}", f"EN 제목·주장 options must contain English prose: {en_joined!r}")

    def test_t1_f01_04_subheading_labels_and_title_fsrs_keys_preserved(self) -> None:
        """T1-F01-04: '소제목' labels preserved and EN/KO 제목·주장 write title-en / title-ko FSRS keys."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _nav_button(page, "유형연습").click()
        _source_tab(page, "교과서").click()
        page.wait_for_timeout(150)

        sec_pick = page.locator(".pick.sec-pick, [role='tablist'][aria-label*='소제목']").first
        sec_pick.wait_for(state="visible", timeout=5000)
        sec_aria = sec_pick.get_attribute("aria-label") or ""
        self.assertIn(
            "소제목",
            sec_aria,
            f"Textbook section picker aria-label must preserve '소제목', got {sec_aria!r}",
        )
        self.assertNotIn(
            "소제목·주장",
            sec_aria,
            f"'소제목' must not be corrupted into '소제목·주장': {sec_aria!r}",
        )

        # Open 제목·주장, answer EN and KO, and inspect localStorage FSRS keys
        title_tab = _practice_tab(page, re.compile(r"제목·주장"))
        self.assertGreater(title_tab.count(), 0, "Practice tab bar must contain '제목·주장' tab.")
        title_tab.first.click()
        page.wait_for_timeout(150)

        lang_tablist = page.locator('[role="tablist"][aria-label*="제목·주장"]').first
        en_tab = lang_tablist.get_by_role("tab", name=re.compile(r"영어")).or_(
            lang_tablist.get_by_role("button", name=re.compile(r"영어"))
        )
        ko_tab = lang_tablist.get_by_role("tab", name=re.compile(r"한글|한국어")).or_(
            lang_tablist.get_by_role("button", name=re.compile(r"한글|한국어"))
        )

        en_tab.first.click()
        page.wait_for_timeout(150)
        en_opts = page.locator(".ttl-opts .opt, .opt-list .opt")
        self.assertEqual(en_opts.count(), 5, "Expected 5 options in EN 제목·주장.")
        en_opts.first.click()
        page.wait_for_timeout(150)

        ko_tab.first.click()
        page.wait_for_timeout(150)
        ko_opts = page.locator(".ttl-opts .opt, .opt-list .opt")
        self.assertEqual(ko_opts.count(), 5, "Expected 5 options in KO 제목·주장.")
        ko_opts.first.click()
        page.wait_for_timeout(150)

        storage: dict[str, str] = page.evaluate(
            "() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k) || '']))"
        )
        en_keys = [k for k in storage if k.startswith("readon-fsrs:title-en:")]
        ko_keys = [k for k in storage if k.startswith("readon-fsrs:title-ko:")]
        self.assertTrue(
            en_keys,
            f"Answering EN 제목·주장 must write a 'readon-fsrs:title-en:*' localStorage key. Keys: {sorted(storage)}",
        )
        self.assertTrue(
            ko_keys,
            f"Answering KO 제목·주장 must write a 'readon-fsrs:title-ko:*' localStorage key. Keys: {sorted(storage)}",
        )

        for key in (en_keys[0], ko_keys[0]):
            parsed = json.loads(storage[key])
            cards = parsed.get("cards", parsed) if isinstance(parsed, dict) else {}
            self.assertGreater(
                len(cards),
                0,
                f"FSRS storage under {key!r} must contain at least 1 persisted card after answering.",
            )

    def test_t1_f01_05_docs_and_readme_reflect_title_claim_and_ratio(self) -> None:
        """T1-F01-05: docs/00..04 and README.md reflect 제목·주장, 4:10 ratio, deferred Module C, and CF Workers/D1."""
        doc_files = [
            "docs/00-ARCHITECTURE.md",
            "docs/01-VOCAB-GRADING-AND-FSRS.md",
            "docs/02-PROBLEM-GENERATION-SPEC.md",
            "docs/03-SCHEMA-AND-QA-GATE.md",
            "docs/04-TEAMWORK-EXECUTION-PLAYBOOK.md",
        ]
        contents: dict[str, str] = {}
        for rel in doc_files:
            path = REPO_ROOT / rel
            self.assertTrue(path.is_file(), f"Required design document missing: {rel}")
            text = path.read_text(encoding="utf-8")
            contents[rel] = text
            self.assertIn(
                "제목·주장",
                text,
                f"Design doc {rel} must reflect the unified '제목·주장' terminology.",
            )

        for rel in ("docs/02-PROBLEM-GENERATION-SPEC.md", "docs/03-SCHEMA-AND-QA-GATE.md"):
            text = contents[rel]
            self.assertIn("210", text, f"{rel} must specify 210 mock 제목·주장 items (21 × 10 = 5 EN + 5 KO).")
            self.assertRegex(
                text,
                r"(4\s*:\s*10|교과서[^\n]{0,40}(4개|2\s*\+\s*2|8개)|8\s*문항|2\s*EN\s*\+\s*2\s*KO|영문\s*2|영어\s*2)",
                f"{rel} must specify the 4:10 textbook-to-mock ratio (4/unit = 2 EN + 2 KO = 8 textbook items).",
            )
            self.assertRegex(
                text,
                r"(보류|deferred|유지|그대로|생략|스킵)",
                f"{rel} must mark Module C (arrangementCues / 무작위 배열 generation) as deferred / kept as-is.",
            )

        readme_path = REPO_ROOT / "README.md"
        self.assertTrue(readme_path.is_file(), "README.md must exist at repository root.")
        readme_text = readme_path.read_text(encoding="utf-8")
        self.assertRegex(
            readme_text,
            r"Cloudflare\s+Workers?",
            "README.md must document Cloudflare Workers architecture/deployment.",
        )
        self.assertRegex(
            readme_text,
            r"\bD1\b",
            "README.md must document Cloudflare D1 SQLite database setup.",
        )
        self.assertIn("제목·주장", readme_text, "README.md must reflect the renamed '제목·주장' practice mode.")


class TestTier1F02FocusEnrichment(E2ETestCase):
    """F-02: Phase 0 Focus Enrichment (grade & isKeyword) (T1-F02-01..05)."""

    def test_t1_f02_01_mock_focus_units_have_explicit_grades(self) -> None:
        """T1-F02-01: All >=229 mock focus units have explicit integer grade in 1..5."""
        data = _eval_corpus_json(
            self.node_runner(),
            """
const invalid = [];
let total = 0;
for (const p of mockPassages) {
  for (let si = 0; si < p.sentences.length; si++) {
    for (const f of (p.sentences[si].focus || [])) {
      total++;
      if (!Number.isInteger(f.grade) || f.grade < 1 || f.grade > 5) {
        invalid.push(`${p.id}:${si}:${f.phrase} -> grade=${String(f.grade)}`);
      }
    }
  }
}
console.log(SENTINEL + JSON.stringify({ passageCount: mockPassages.length, total, invalidCount: invalid.length, sample: invalid.slice(0, 10) }));
""",
        )
        self.assertEqual(data["passageCount"], 21, f"Expected 21 mock passages, got {data['passageCount']}.")
        self.assertGreaterEqual(data["total"], 229, f"Expected >= 229 mock focus units, got {data['total']}.")
        self.assertEqual(
            data["invalidCount"],
            0,
            f"All mock focus units must have explicit integer grade 1..5; "
            f"{data['invalidCount']} missing/invalid: {data['sample']}",
        )

    def test_t1_f02_02_textbook_focus_units_have_explicit_grades(self) -> None:
        """T1-F02-02: All >=110 textbook focus units have explicit integer grade in 1..5."""
        data = _eval_corpus_json(
            self.node_runner(),
            """
const invalid = [];
let total = 0;
for (const p of textbookPassages) {
  for (let si = 0; si < p.sentences.length; si++) {
    for (const f of (p.sentences[si].focus || [])) {
      total++;
      if (!Number.isInteger(f.grade) || f.grade < 1 || f.grade > 5) {
        invalid.push(`${p.id}:${si}:${f.phrase} -> grade=${String(f.grade)}`);
      }
    }
  }
}
console.log(SENTINEL + JSON.stringify({ passageCount: textbookPassages.length, total, invalidCount: invalid.length, sample: invalid.slice(0, 10) }));
""",
        )
        self.assertEqual(data["passageCount"], 2, f"Expected 2 textbook lessons, got {data['passageCount']}.")
        self.assertGreaterEqual(data["total"], 110, f"Expected >= 110 textbook focus units, got {data['total']}.")
        self.assertEqual(
            data["invalidCount"],
            0,
            f"All textbook focus units must have explicit integer grade 1..5; "
            f"{data['invalidCount']} missing/invalid: {data['sample']}",
        )

    def test_t1_f02_03_mock_and_textbook_tag_thematic_keywords(self) -> None:
        """T1-F02-03: Both mock (>=15) and textbook (>=10) tag isKeyword:true including >=1 grade-5 keyword each."""
        data = _eval_corpus_json(
            self.node_runner(),
            """
const countKeywords = (passages) => {
  let kw = 0;
  let g5kw = 0;
  for (const p of passages) {
    for (const s of p.sentences) {
      for (const f of (s.focus || [])) {
        if (f.isKeyword === true) {
          kw++;
          if (f.grade === 5) g5kw++;
        }
      }
    }
  }
  return { kw, g5kw };
};
console.log(SENTINEL + JSON.stringify({
  mock: countKeywords(mockPassages),
  textbook: countKeywords(textbookPassages),
}));
""",
        )
        self.assertGreaterEqual(
            data["mock"]["kw"],
            15,
            f"Mock passages must tag >= 15 thematic isKeyword:true units, got {data['mock']['kw']}.",
        )
        self.assertGreaterEqual(
            data["mock"]["g5kw"],
            1,
            f"Mock passages must include >= 1 grade-5 keyword (isKeyword:true & grade:5), got {data['mock']['g5kw']}.",
        )
        self.assertGreaterEqual(
            data["textbook"]["kw"],
            10,
            f"Textbook passages must tag >= 10 thematic isKeyword:true units, got {data['textbook']['kw']}.",
        )
        self.assertGreaterEqual(
            data["textbook"]["g5kw"],
            1,
            f"Textbook passages must include >= 1 grade-5 keyword (isKeyword:true & grade:5), got {data['textbook']['g5kw']}.",
        )

    def test_t1_f02_04_all_focus_phrases_exact_substring_match(self) -> None:
        """T1-F02-04: 100% exact substring match and non-empty meaning across all 284 sentences."""
        data = _eval_corpus_json(
            self.node_runner(),
            """
const allPassages = [...mockPassages, ...textbookPassages];
let sentenceCount = 0;
let focusCount = 0;
const misses = [];
const emptyMeanings = [];
for (const p of allPassages) {
  for (let si = 0; si < p.sentences.length; si++) {
    sentenceCount++;
    const s = p.sentences[si];
    for (const f of (s.focus || [])) {
      focusCount++;
      if (typeof f.phrase !== 'string' || !s.en.includes(f.phrase)) {
        misses.push(`${p.id}:${si}:${String(f.phrase)}`);
      }
      if (typeof f.meaning !== 'string' || f.meaning.trim().length === 0) {
        emptyMeanings.push(`${p.id}:${si}:${String(f.phrase)}`);
      }
    }
  }
}
console.log(SENTINEL + JSON.stringify({
  sentenceCount,
  focusCount,
  missesCount: misses.length,
  missesSample: misses.slice(0, 10),
  emptyMeaningsCount: emptyMeanings.length,
  emptyMeaningsSample: emptyMeanings.slice(0, 10),
}));
""",
        )
        self.assertEqual(data["sentenceCount"], 284, f"Expected 284 total sentences, got {data['sentenceCount']}.")
        self.assertGreaterEqual(data["focusCount"], 339, f"Expected >= 339 focus units, got {data['focusCount']}.")
        self.assertEqual(
            data["missesCount"],
            0,
            f"Every focus.phrase must be an exact substring of sentence.en; "
            f"{data['missesCount']} misses: {data['missesSample']}",
        )
        self.assertEqual(
            data["emptyMeaningsCount"],
            0,
            f"Every focus.meaning must be non-empty; {data['emptyMeaningsCount']} empty: {data['emptyMeaningsSample']}",
        )

    def test_t1_f02_05_all_five_grades_populated_across_corpus(self) -> None:
        """T1-F02-05: Grade histogram across grades 1..5 has >= 10 units per grade."""
        data = _eval_corpus_json(
            self.node_runner(),
            """
const hist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
let other = 0;
for (const p of [...mockPassages, ...textbookPassages]) {
  for (const s of p.sentences) {
    for (const f of (s.focus || [])) {
      if (f.grade in hist) hist[f.grade]++;
      else other++;
    }
  }
}
console.log(SENTINEL + JSON.stringify({ hist, other }));
""",
        )
        self.assertEqual(data["other"], 0, f"Found {data['other']} focus units with missing/out-of-range grade.")
        for g in ("1", "2", "3", "4", "5"):
            count = data["hist"][g]
            self.assertGreaterEqual(
                count,
                10,
                f"Grade {g} must have >= 10 focus units across combined corpus, got {count}. Full histogram: {data['hist']}",
            )


class TestTier1F03AutomatedQAGate(E2ETestCase):
    """F-03: Automated QA Gate (scripts/validate-banks.mts) (T1-F03-01..05)."""

    def _run_validate_banks(self) -> tuple[int, str]:
        script_path: Path = REPO_ROOT / "scripts" / "validate-banks.mts"
        self.assertTrue(
            script_path.is_file(),
            f"QA Gate script not found at {script_path}. Feature F-03 requires scripts/validate-banks.mts.",
        )
        res = self.node_runner().run_ts_file("scripts/validate-banks.mts", timeout=90.0)
        combined = f"{res.stdout}\n{res.stderr}".strip()
        return res.returncode, combined

    def test_t1_f03_01_validate_banks_script_exists_and_exits_zero(self) -> None:
        """T1-F03-01: scripts/validate-banks.mts exists and exits with status code 0."""
        rc, output = self._run_validate_banks()
        self.assertEqual(
            rc,
            0,
            f"scripts/validate-banks.mts must exit 0 (0 QA errors), got rc={rc}.\n--- output ---\n{output[-2000:]}",
        )

    def test_t1_f03_02_qa_gate_reports_zero_errors_and_bank_summaries(self) -> None:
        """T1-F03-02: QA Gate reports 0 errors and summarizes vocab, title, and level test banks."""
        rc, output = self._run_validate_banks()
        self.assertEqual(rc, 0, f"QA Gate failed with rc={rc}.\n{output[-2000:]}")
        self.assertNotRegex(
            output,
            r"(?im)^\s*(?:\[?(?:ERROR|FAIL)\]?|❌|✗)\b",
            f"QA Gate output must contain zero ERROR/FAIL lines.\n{output[-2000:]}",
        )
        self.assertRegex(
            output,
            r"(?i)(0\s*errors?|errors?\s*[:=]\s*0|오류\s*[:=：]?\s*0|0\s*개?\s*오류|PASS)",
            f"QA Gate output must explicitly confirm 0 errors / PASS.\n{output[-2000:]}",
        )
        self.assertRegex(output, r"(?i)(vocab|어휘)", f"QA Gate summary must report vocab bank.\n{output[-1500:]}")
        self.assertRegex(output, r"(?i)(title|제목)", f"QA Gate summary must report 제목·주장 bank.\n{output[-1500:]}")
        self.assertRegex(output, r"(?i)(level|수준)", f"QA Gate summary must report level test bank.\n{output[-1500:]}")

    def test_t1_f03_03_qa_gate_validates_substring_and_union_coverage(self) -> None:
        """T1-F03-03: QA Gate verifies substring integrity and 100% union coverage."""
        rc, output = self._run_validate_banks()
        self.assertEqual(rc, 0, f"QA Gate failed with rc={rc}.\n{output[-2000:]}")
        self.assertRegex(
            output,
            r"(?i)(substring|부분\s*문자열|원문|focus|284|339)",
            f"QA Gate output must confirm substring/focus validation ran.\n{output[-2000:]}",
        )
        self.assertRegex(
            output,
            r"(?i)(coverage|커버리지|union|합집합|339|100%)",
            f"QA Gate output must confirm union/vocab coverage validation passed.\n{output[-2000:]}",
        )

    def test_t1_f03_04_qa_gate_validates_skew_cap_and_phonetic_rules(self) -> None:
        """T1-F03-04: QA Gate validates global skew reuse <= 4 and phonetic a/an & casing checks."""
        rc, output = self._run_validate_banks()
        self.assertEqual(rc, 0, f"QA Gate failed with rc={rc}.\n{output[-2000:]}")
        self.assertRegex(
            output,
            r"(?i)skew",
            f"QA Gate output must report global skew reuse validation.\n{output[-2000:]}",
        )
        self.assertRegex(
            output,
            r"(?i)(a/an|phonetic|관사|발음|casing|대문자|capital)",
            f"QA Gate output must report phonetic a/an or casing validation.\n{output[-2000:]}",
        )

    def test_t1_f03_05_qa_gate_validates_title_ratio_and_level_test_counts(self) -> None:
        """T1-F03-05: QA Gate validates 210 mock + 8 textbook 제목·주장 items and 100 level test items."""
        rc, output = self._run_validate_banks()
        self.assertEqual(rc, 0, f"QA Gate failed with rc={rc}.\n{output[-2000:]}")
        self.assertRegex(
            output,
            r"\b(210|218)\b",
            f"QA Gate output must report mock/total 제목·주장 count (210 or 218).\n{output[-2000:]}",
        )
        self.assertRegex(
            output,
            r"\b8\b",
            f"QA Gate output must report textbook 제목·주장 count (8).\n{output[-2000:]}",
        )
        self.assertRegex(
            output,
            r"\b100\b",
            f"QA Gate output must report 100 level test items.\n{output[-2000:]}",
        )
