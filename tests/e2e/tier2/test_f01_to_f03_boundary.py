"""Tier 2 E2E Boundary, Corner & Negative Tests — Features F-01, F-02, F-03 (15 tests).

Covers:
- T2-F01-01..05: `제목·주장` rename completeness, FSRS isolation, docs 4:10 ratio, `소제목` preservation, reload state
- T2-F02-01..05: Focus `grade` bounds, trimming, key uniqueness, empty-focus resilience, grade-5 keyword override
- T2-F03-01..05: QA Gate non-stub verification, `a`/`an` phonetics, orphan key check, intra-entry/self-echo duplicates, determinism
"""

from __future__ import annotations

import re
from pathlib import Path

from playwright.sync_api import Page

from tests.e2e import REPO_ROOT
from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    NodeRunner,
    enter_app_as_guest,
)

# ---------------------------------------------------------------------------
# Shared helpers for F-01..F-03 tests
# ---------------------------------------------------------------------------

_PHONETIC_TS_HELPER = r"""
const VOWEL_SOUND_H = /^(honest|hour|heir|honor|honour|herb|homage)/i;
const CONSONANT_SOUND_VOWEL = /^(uni(que|form|vers|t\b|ts\b|ted|on|lateral|sex|son|fy|fied)|use(r|rs|ful|less|d|s)?\b|usu(al|ally|rp)|utensil|utilit|uranium|europ|euphem|euphor|eulog|euthan|one\b|once\b|ouija)/i;

function startsWithVowelSound(raw) {
  const cleaned = String(raw || '').trim().replace(/^["'(\[\u2018\u201c]+/, '');
  const firstWord = (cleaned.split(/[\s\-/]+/)[0] || '').toLowerCase();
  if (!firstWord) return false;
  if (VOWEL_SOUND_H.test(firstWord)) return true;
  if (CONSONANT_SOUND_VOWEL.test(firstWord)) return false;
  return /^[aeiou]/.test(firstWord);
}
"""


def _open_nav_tab(page: Page, tab_name: str) -> None:
    nav = page.get_by_role("navigation", name="주요 메뉴")
    nav.get_by_role("button", name=tab_name, exact=True).click()


def _select_source_tab(page: Page, source_name: str) -> None:
    tabs = page.get_by_role("tablist", name="출처 선택")
    tabs.get_by_role("tab", name=source_name, exact=True).click()


def _open_title_claim_tab(page: Page) -> None:
    prac_tabs = page.get_by_role("tablist", name="유형 선택")
    btn = prac_tabs.get_by_role("tab", name=re.compile(r"제목·주장")).or_(
        prac_tabs.get_by_role("button", name=re.compile(r"제목·주장"))
    )
    if btn.count() == 0:
        raise AssertionError(
            "F-01 requirement not met: Practice tab '제목·주장' not found in '유형 선택' tablist "
            "(legacy '제목 판단' must be renamed to '제목·주장')."
        )
    btn.first.click()


def _get_title_lang_tab(page: Page, lang: str):
    tablist = page.get_by_role("tablist", name=re.compile(r"제목·주장"))
    if tablist.count() == 0:
        raise AssertionError(
            "F-01 requirement not met: Language tablist with aria-label containing '제목·주장' not found."
        )
    pattern = re.compile(r"영어") if lang == "en" else re.compile(r"한글")
    tab = tablist.first.get_by_role("tab", name=pattern).or_(
        tablist.first.get_by_role("button", name=pattern)
    )
    if tab.count() == 0:
        raise AssertionError(f"F-01 language subtab for lang={lang!r} not found.")
    return tab.first


# ---------------------------------------------------------------------------
# Feature F-01 Boundary & Negative Tests (T2-F01-01..05)
# ---------------------------------------------------------------------------


class TestT2F01RenameBoundary(E2ETestCase):
    """T2-F01-01..05: Boundary & regression checks for `제목` -> `제목·주장` rename and 4:10 ratio."""

    def test_t2_f01_01_zero_leftover_legacy_title_judge_strings(self) -> None:
        """T2-F01-01: Zero leftover '제목 판단' or '이 지문에 맞는 제목은?' across Home, Passage, Practice."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        forbidden_text_patterns = [
            (r"제목\s*판단", "legacy '제목 판단'"),
            (r"이\s*지문에\s*맞는\s*제목은\?", "legacy prompt '이 지문에 맞는 제목은?'"),
            (r"소제목·주장", "corrupted '소제목·주장'"),
            (r"대제목·주장", "corrupted '대제목·주장'"),
            (r"영어\s*제목(?!·주장)", "unrenamed '영어 제목'"),
            (r"한글\s*제목(?!·주장)", "unrenamed '한글 제목'"),
        ]
        forbidden_aria_patterns = [
            (r"제목\s*판단", "legacy aria-label '제목 판단'"),
            (r"제목\s*언어(?!.*제목·주장)", "unrenamed aria-label '제목 언어'"),
            (r"소제목·주장", "corrupted aria-label '소제목·주장'"),
            (r"대제목·주장", "corrupted aria-label '대제목·주장'"),
        ]

        def audit_current_view(view_label: str) -> str:
            snap = page.evaluate(
                """() => {
                    const text = document.body ? document.body.innerText : '';
                    const arias = Array.from(document.querySelectorAll('[aria-label]'))
                        .map(el => el.getAttribute('aria-label') || '');
                    return { text, arias };
                }"""
            )
            text: str = snap["text"]
            arias: list[str] = snap["arias"]
            for pat, desc in forbidden_text_patterns:
                self.assertIsNone(
                    re.search(pat, text),
                    f"[{view_label}] Found {desc} in rendered DOM text.",
                )
            for aria in arias:
                for pat, desc in forbidden_aria_patterns:
                    self.assertIsNone(
                        re.search(pat, aria),
                        f"[{view_label}] Found {desc} in aria-label={aria!r}.",
                    )
            return text

        home_text = audit_current_view("Home")
        self.assertIn(
            "제목·주장",
            home_text,
            "Home screen must display renamed '제목·주장' practice entry.",
        )

        # Passage view (Mock & Textbook)
        _open_nav_tab(page, "지문")
        audit_current_view("Passage-Mock")
        _select_source_tab(page, "교과서")
        audit_current_view("Passage-Textbook")

        # Practice view across Mock & Textbook and all 3 tabs
        _open_nav_tab(page, "유형연습")
        for src in ("모의고사", "교과서"):
            _select_source_tab(page, src)
            prac_tabs = page.get_by_role("tablist", name="유형 선택")
            prac_tabs.get_by_role("button", name="무작위 배열").or_(
                prac_tabs.get_by_role("tab", name="무작위 배열")
            ).first.click()
            audit_current_view(f"Practice-{src}-Arrange")

            _open_title_claim_tab(page)
            ttl_text = audit_current_view(f"Practice-{src}-TitleClaim")
            self.assertIn(
                "제목·주장",
                ttl_text,
                f"Practice-{src} title-claim view must display '제목·주장'.",
            )

            prac_tabs.get_by_role("button", name="어휘 변형").or_(
                prac_tabs.get_by_role("tab", name="어휘 변형")
            ).first.click()
            audit_current_view(f"Practice-{src}-Vocab")

    def test_t2_f01_02_title_en_ko_fsrs_strictly_isolated(self) -> None:
        """T2-F01-02: Rating an EN '제목·주장' item does not alter title-ko FSRS or due count."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "모의고사")
        _open_title_claim_tab(page)

        # Capture KO due count before answering EN
        _get_title_lang_tab(page, "ko").click()
        ko_meta_before = page.locator(".qmeta").inner_text()
        m_before = re.search(r"풀 차례인 지문 (\d+)개", ko_meta_before)
        self.assertIsNotNone(m_before, f"Expected due counter in KO qmeta, got: {ko_meta_before!r}")
        assert m_before is not None
        ko_due_before = int(m_before.group(1))
        self.assertEqual(ko_due_before, 21, "All 21 mock passages should be ready for a fresh Korean title session.")

        # Switch to EN and answer 1 question
        _get_title_lang_tab(page, "en").click()
        opts = page.locator(".ttl-opts button.opt")
        self.assertEqual(opts.count(), 5, "Expected 5 options in EN '제목·주장'.")
        opts.first.click()
        page.wait_for_timeout(200)

        # Inspect localStorage FSRS keys for title-en vs title-ko
        storage_check = page.evaluate(
            """() => {
                const enCards = {};
                const koCards = {};
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (!k) continue;
                    if (k.startsWith('readon-fsrs:title-en:')) {
                        const parsed = JSON.parse(localStorage.getItem(k) || '{}');
                        Object.assign(enCards, parsed.cards || {});
                    }
                    if (k.startsWith('readon-fsrs:title-ko:')) {
                        const parsed = JSON.parse(localStorage.getItem(k) || '{}');
                        Object.assign(koCards, parsed.cards || {});
                    }
                }
                return { enCount: Object.keys(enCards).length, koCount: Object.keys(koCards).length };
            }"""
        )
        self.assertGreaterEqual(
            storage_check["enCount"],
            1,
            "Answering an EN '제목·주장' question must write >= 1 card to readon-fsrs:title-en:*.",
        )
        self.assertEqual(
            storage_check["koCount"],
            0,
            "Answering an EN '제목·주장' question must NOT write any card to readon-fsrs:title-ko:*.",
        )

        # Switch back to KO and verify due count did not change
        _get_title_lang_tab(page, "ko").click()
        ko_meta_after = page.locator(".qmeta").inner_text()
        m_after = re.search(r"풀 차례인 지문 (\d+)개", ko_meta_after)
        self.assertIsNotNone(m_after, f"Expected due counter in KO qmeta after EN answer, got: {ko_meta_after!r}")
        assert m_after is not None
        self.assertEqual(
            int(m_after.group(1)),
            ko_due_before,
            f"title-ko due count changed from {ko_due_before} to {m_after.group(1)} after rating title-en!",
        )

    def test_t2_f01_03_docs_no_stale_ratio_or_16_textbook_claims(self) -> None:
        """T2-F01-03: docs/02 & docs/03 reflect 4:10 ratio (210 mock : 8 textbook) and drop stale 92+92 / 16 claims."""
        doc02_path = Path(REPO_ROOT) / "docs" / "02-PROBLEM-GENERATION-SPEC.md"
        doc03_path = Path(REPO_ROOT) / "docs" / "03-SCHEMA-AND-QA-GATE.md"
        self.assertTrue(doc02_path.is_file(), f"Missing {doc02_path}")
        self.assertTrue(doc03_path.is_file(), f"Missing {doc03_path}")

        doc02 = doc02_path.read_text(encoding="utf-8")
        doc03 = doc03_path.read_text(encoding="utf-8")

        for name, text in (("docs/02-PROBLEM-GENERATION-SPEC.md", doc02), ("docs/03-SCHEMA-AND-QA-GATE.md", doc03)):
            self.assertIn("제목·주장", text, f"{name} must use unified '제목·주장' terminology.")
            self.assertRegex(
                text,
                r"4\s*:\s*10",
                f"{name} must document the 4:10 textbook-to-mock ratio.",
            )
            self.assertIn("210", text, f"{name} must specify 210 mock '제목·주장' items.")
            self.assertRegex(
                text,
                r"8\s*문항",
                f"{name} must specify 8 textbook '제목·주장' items (2 lessons x 4 sets).",
            )
            self.assertNotRegex(
                text,
                r"92\s*\+\s*92|92\s*세트|총\s*184\s*문항|23\s*지문\s*[×x*]\s*8",
                f"{name} still retains stale legacy 92+92 / 184-item title bank count claims.",
            )
            self.assertNotRegex(
                text,
                r"교과서[^\n]{0,40}(?:4\s*\+\s*4|16\s*문항|과당\s*8\s*세트)",
                f"{name} still retains stale legacy textbook 4+4=8/lesson (16 total) claim.",
            )
            self.assertNotIn("소제목·주장", text, f"{name} corrupted '소제목' into '소제목·주장'.")

    def test_t2_f01_04_textbook_subheadings_unaffected_by_rename(self) -> None:
        """T2-F01-04: Textbook 2과 (3 subheadings) and 4과 (4 subheadings) render in paired & separate modes."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "지문")
        _select_source_tab(page, "교과서")

        expected = {
            "2과": [
                "Science Is for Everyone",
                "Classifying Galaxies",
                "Chasing Steve",
            ],
            "4과": [
                "Breaking the Cycle",
                "Right-to-Repair Movement",
                "Repairability Index",
                "Repair Cafés",
            ],
        }

        picker = page.get_by_role("tablist", name="지문 선택")
        for lesson_label, subheadings in expected.items():
            picker.get_by_role("tab", name=lesson_label, exact=True).click()
            # Paired mode (한개씩)
            page.locator(".dock").get_by_role("button", name="한개씩", exact=True).click()
            paired_text = page.locator(".sheet").inner_text()
            for sub in subheadings:
                self.assertIn(sub, paired_text, f"[{lesson_label} paired] Missing subheading {sub!r}.")
            self.assertNotIn("소제목·주장", paired_text)

            # Separate mode (한번에)
            page.locator(".dock").get_by_role("button", name="한번에", exact=True).click()
            separate_text = page.locator(".sheet").inner_text()
            for sub in subheadings:
                self.assertIn(sub, separate_text, f"[{lesson_label} separate] Missing subheading {sub!r}.")
            self.assertNotIn("소제목·주장", separate_text)

        # Also confirm textbook practice section picker preserves '소제목' ARIA label
        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "교과서")
        prac_tabs = page.get_by_role("tablist", name="유형 선택")
        prac_tabs.get_by_role("button", name="무작위 배열").or_(
            prac_tabs.get_by_role("tab", name="무작위 배열")
        ).first.click()
        sec_pick = page.get_by_role("tablist", name=re.compile(r"소제목"))
        self.assertGreater(sec_pick.count(), 0, "Textbook section picker must preserve '소제목' in aria-label.")
        aria_val = sec_pick.first.get_attribute("aria-label") or ""
        self.assertNotIn("소제목·주장", aria_val)

    def test_t2_f01_05_reload_preserves_korean_title_lang_and_tab(self) -> None:
        """T2-F01-05: Selecting Korean '제목·주장' persists titleLang='ko' across full page reload."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        _open_nav_tab(page, "유형연습")
        _select_source_tab(page, "모의고사")
        _open_title_claim_tab(page)

        ko_tab = _get_title_lang_tab(page, "ko")
        ko_tab.click()
        self.assertEqual(ko_tab.get_attribute("aria-selected"), "true")

        # Reload page and navigate back to Practice -> 제목·주장
        page.reload(wait_until="domcontentloaded")
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=True)
        _open_nav_tab(page, "유형연습")
        _open_title_claim_tab(page)

        ko_tab_after = _get_title_lang_tab(page, "ko")
        self.assertEqual(
            ko_tab_after.get_attribute("aria-selected"),
            "true",
            "Reloading the page must preserve titleLang='ko' selection in '제목·주장'.",
        )
        first_opt_text = page.locator(".ttl-opts button.opt").first.inner_text()
        self.assertRegex(
            first_opt_text,
            r"[가-힣]",
            f"After reload in KO mode, options must be Korean; got {first_opt_text!r}",
        )


# ---------------------------------------------------------------------------
# Feature F-02 Boundary & Negative Tests (T2-F02-01..05)
# ---------------------------------------------------------------------------


class TestT2F02FocusBoundary(E2ETestCase):
    """T2-F02-01..05: Focus enrichment grade bounds, trimming, uniqueness, empty focus, keyword override."""

    def test_t2_f02_01_zero_out_of_range_grades_in_focus_units(self) -> None:
        """T2-F02-01: Every focus unit across all 23 passages has explicit integer grade in {1,2,3,4,5}."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const all = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];
        let total = 0;
        let mockCount = 0;
        let tbCount = 0;
        const invalid = [];
        for (const p of all) {{
            p.sentences.forEach((s, si) => {{
                for (const f of s.focus) {{
                    total++;
                    if (p.source === '모의고사') mockCount++; else tbCount++;
                    const ok = typeof f.grade === 'number' && Number.isInteger(f.grade) && f.grade >= 1 && f.grade <= 5;
                    if (!ok) {{
                        invalid.push({{ key: `${{p.id}}:${{si}}:${{f.phrase}}`, grade: f.grade }});
                    }}
                }}
            }});
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            passages: all.length,
            total,
            mockCount,
            tbCount,
            invalidCount: invalid.length,
            sampleInvalid: invalid.slice(0, 10),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Node eval_ts failed:\n{res.stderr}")
        data = res.json_data
        self.assertIsNotNone(data, f"No JSON output from NodeRunner:\n{res.stdout}\n{res.stderr}")
        self.assertEqual(data["passages"], 23)
        self.assertGreaterEqual(data["mockCount"], 229)
        self.assertGreaterEqual(data["tbCount"], 110)
        self.assertEqual(
            data["invalidCount"],
            0,
            f"F-02 requirement violated: {data['invalidCount']} focus unit(s) lack valid integer grade 1..5. "
            f"Samples: {data['sampleInvalid']}",
        )

    def test_t2_f02_02_zero_empty_or_untrimmed_phrases_and_meanings(self) -> None:
        """T2-F02-02: Every focus phrase (>=2 chars) and meaning (>=1 char) is trimmed, clean, and present in sentence."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const all = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];
        let total = 0;
        const bad = [];
        for (const p of all) {{
            p.sentences.forEach((s, si) => {{
                for (const f of s.focus) {{
                    total++;
                    const phraseOk = typeof f.phrase === 'string'
                        && f.phrase === f.phrase.trim()
                        && f.phrase.length >= 2
                        && !/\\s{{2,}}/.test(f.phrase);
                    const meaningOk = typeof f.meaning === 'string'
                        && f.meaning === f.meaning.trim()
                        && f.meaning.length >= 1;
                    const substrOk = typeof f.phrase === 'string' && s.en.includes(f.phrase);
                    if (!phraseOk || !meaningOk || !substrOk) {{
                        bad.push({{
                            key: `${{p.id}}:${{si}}:${{f.phrase}}`,
                            phraseOk,
                            meaningOk,
                            substrOk,
                            meaning: f.meaning,
                        }});
                    }}
                }}
            }});
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{ total, badCount: bad.length, sample: bad.slice(0, 10) }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Node eval_ts failed:\n{res.stderr}")
        data = res.json_data
        self.assertGreaterEqual(data["total"], 339)
        self.assertEqual(
            data["badCount"],
            0,
            f"Found {data['badCount']} malformed focus unit(s): {data['sample']}",
        )

    def test_t2_f02_03_zero_duplicate_focus_keys_across_passages(self) -> None:
        """T2-F02-03: Zero duplicate (passageId, sentenceIndex, phrase) keys across all 284 sentences."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const all = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];
        const seen = new Set();
        const dupes = [];
        let total = 0;
        let sentences = 0;
        for (const p of all) {{
            p.sentences.forEach((s, si) => {{
                sentences++;
                for (const f of [...s.focus, ...(s.teacherFocus ?? [])]) {{
                    total++;
                    const key = `${{p.id}}:${{si}}:${{f.phrase}}`;
                    if (seen.has(key)) dupes.push(key);
                    seen.add(key);
                }}
            }});
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            sentences,
            total,
            uniqueCount: seen.size,
            dupes,
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Node eval_ts failed:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["sentences"], 284)
        self.assertEqual(
            data["dupes"],
            [],
            f"Duplicate (passageId, sentenceIndex, phrase) keys found: {data['dupes']}",
        )
        self.assertEqual(data["uniqueCount"], data["total"])

    def test_t2_f02_04_empty_focus_sentences_handled_gracefully(self) -> None:
        """T2-F02-04: Sentences with focus: [] (e.g., salutations) do not crash recall card builder."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const {{ buildAllPassageRecallCards, getPassageSections }} = await import('./src/lib/fsrsPipelines.ts');
        const all = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];
        let emptySentenceCount = 0;
        const mismatches = [];
        for (const p of all) {{
            let expectedFocus = 0;
            for (const s of p.sentences) {{
                if (s.focus.length === 0 && !s.teacherFocus?.length) emptySentenceCount++;
                for (const f of [...s.focus, ...(s.teacherFocus ?? [])]) {{
                    if (f.phrase && s.en.includes(f.phrase)) expectedFocus++;
                }}
            }}
            const meaningCards = buildAllPassageRecallCards('meaning', p);
            const clozeCards = buildAllPassageRecallCards('cloze', p);
            if (meaningCards.length !== expectedFocus || clozeCards.length !== expectedFocus) {{
                mismatches.push({{ id: p.id, expectedFocus, m: meaningCards.length, c: clozeCards.length }});
            }}
            const secs = getPassageSections(p, 0);
            if (secs.length === 0) mismatches.push({{ id: p.id, error: 'no sections' }});
        }}
        // Synthetic passage containing ONLY empty focus sentences
        const synthetic = {{
            id: 'synthetic-empty',
            source: '모의고사',
            collection: 'test · 0번',
            label: '0번',
            title: 'Empty',
            topic: 'Empty',
            sentences: [{{ en: 'To whom it may concern,', ko: '관계자분께,', focus: [] }}],
        }};
        const syntheticCards = buildAllPassageRecallCards('meaning', synthetic);
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            emptySentenceCount,
            mismatches,
            syntheticCount: syntheticCards.length,
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Node eval_ts failed:\n{res.stderr}")
        data = res.json_data
        self.assertGreater(
            data["emptySentenceCount"],
            0,
            "Expected corpus to contain sentences with focus: [] (e.g., salutation lines).",
        )
        self.assertEqual(data["mismatches"], [], f"Recall card mismatches on corpus passages: {data['mismatches']}")
        self.assertEqual(data["syntheticCount"], 0, "Empty-focus synthetic passage must produce 0 recall cards.")

    def test_t2_f02_05_grade5_keyword_overrides_user_grade1_in_transform_eligible(self) -> None:
        """T2-F02-05: Grade-5 isKeyword=true overrides userGrade=1, while non-keyword grade-5 excludes userGrade=4."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const {{ isTransformEligible }} = await import('./src/lib/fsrsPipelines.ts');

        function inspect(passages) {{
            let g5KwCount = 0;
            let g5NonKwCount = 0;
            const errors = [];
            for (const p of passages) {{
                p.sentences.forEach((s, si) => {{
                    for (const f of s.focus) {{
                        if (f.grade === 5 && f.isKeyword === true) {{
                            g5KwCount++;
                            if (isTransformEligible(f, 1) !== true) {{
                                errors.push(`grade-5 keyword ${{p.id}}:${{si}}:${{f.phrase}} not eligible at userGrade=1`);
                            }}
                            if (isTransformEligible(f, 4) !== true) {{
                                errors.push(`grade-5 keyword ${{p.id}}:${{si}}:${{f.phrase}} not eligible at userGrade=4`);
                            }}
                        }} else if (f.grade === 5 && !f.isKeyword) {{
                            g5NonKwCount++;
                            if (isTransformEligible(f, 1) !== false) {{
                                errors.push(`non-keyword grade-5 ${{p.id}}:${{si}}:${{f.phrase}} leaked at userGrade=1`);
                            }}
                            if (isTransformEligible(f, 4) !== false) {{
                                errors.push(`non-keyword grade-5 ${{p.id}}:${{si}}:${{f.phrase}} leaked at userGrade=4`);
                            }}
                            if (isTransformEligible(f, 5) !== true) {{
                                errors.push(`non-keyword grade-5 ${{p.id}}:${{si}}:${{f.phrase}} excluded at userGrade=5`);
                            }}
                        }}
                    }}
                }});
            }}
            return {{ g5KwCount, g5NonKwCount, errors }};
        }}

        const mockRes = inspect(mock2026SepG2Passages);
        const tbRes = inspect(textbookNeungyul2Passages);
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{ mock: mockRes, textbook: tbRes }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Node eval_ts failed:\n{res.stderr}")
        data = res.json_data
        self.assertGreaterEqual(
            data["mock"]["g5KwCount"],
            1,
            "F-02 requirement: Mock corpus must contain at least one grade-5 isKeyword=true focus unit.",
        )
        self.assertGreaterEqual(
            data["textbook"]["g5KwCount"],
            1,
            "F-02 requirement: Textbook corpus must contain at least one grade-5 isKeyword=true focus unit.",
        )
        self.assertGreaterEqual(
            data["mock"]["g5NonKwCount"] + data["textbook"]["g5NonKwCount"],
            1,
            "Corpus must contain at least one non-keyword grade-5 focus unit to verify exclusion.",
        )
        self.assertEqual(data["mock"]["errors"], [], f"Mock eligibility errors: {data['mock']['errors']}")
        self.assertEqual(data["textbook"]["errors"], [], f"Textbook eligibility errors: {data['textbook']['errors']}")


# ---------------------------------------------------------------------------
# Feature F-03 Boundary & Negative Tests (T2-F03-01..05)
# ---------------------------------------------------------------------------


class TestT2F03QaGateBoundary(E2ETestCase):
    """T2-F03-01..05: Automated QA Gate non-stub checks, phonetics, orphan keys, duplicates, determinism."""

    def test_t2_f03_01_qa_gate_verifies_all_banks_and_not_stub(self) -> None:
        """T2-F03-01: scripts/validate-banks.mts executes real multi-category validation (not a no-op stub)."""
        script_path = Path(REPO_ROOT) / "scripts" / "validate-banks.mts"
        self.assertTrue(script_path.is_file(), f"Missing QA gate script: {script_path}")

        res = self.node_runner().run_ts_file(script_path, timeout=90.0)
        combined = (res.stdout + "\n" + res.stderr).strip()
        self.assertEqual(
            res.returncode,
            0,
            f"QA Gate scripts/validate-banks.mts failed with rc={res.returncode}:\n{combined[-2000:]}",
        )
        self.assertGreater(
            len(combined),
            80,
            f"QA Gate output is suspiciously short (possible no-op stub): {combined!r}",
        )
        # Must report real inspected counts covering vocab (>=339 / >=3051), title (210/8/218), and level test (100)
        self.assertRegex(
            combined,
            r"(339|3[4-9]\d|3,?0[5-9]\d|3,?[1-9]\d\d)",
            f"QA Gate output must report inspected vocab bank volume (>=339 entries / >=3,051 candidates):\n{combined[-1200:]}",
        )
        self.assertRegex(
            combined,
            r"\b(218|210)\b",
            f"QA Gate output must report inspected '제목·주장' count (210 mock / 218 total):\n{combined[-1200:]}",
        )
        self.assertRegex(
            combined,
            r"\b100\b",
            f"QA Gate output must report inspected Level Test count (100):\n{combined[-1200:]}",
        )

    def test_t2_f03_02_phonetic_a_an_exceptions_across_all_slots(self) -> None:
        """T2-F03-02: Every a/an focus slot in allVocabTransforms obeys English phonetic pronunciation rules."""
        script = f"""
        {_PHONETIC_TS_HELPER}
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const allPassages = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];

        let checkedA = 0;
        let checkedAn = 0;
        const missingKeys = [];
        const violations = [];

        for (const p of allPassages) {{
            p.sentences.forEach((s, si) => {{
                for (const f of s.focus) {{
                    const pos = s.en.indexOf(f.phrase);
                    if (pos < 0) continue;
                    const prefix = s.en.slice(0, pos);
                    const match = prefix.match(/\\b(a|an)\\s+$/i);
                    if (!match) continue;
                    const article = match[1].toLowerCase();
                    if (article === 'a') checkedA++; else checkedAn++;

                    const key = `${{p.id}}:${{si}}:${{f.phrase}}`;
                    const entry = allVocab[key];
                    if (!entry) {{
                        missingKeys.push(key);
                        continue;
                    }}
                    for (const kind of ['syn', 'ant', 'skew']) {{
                        for (const cand of (entry[kind] || [])) {{
                            const vowel = startsWithVowelSound(cand);
                            if (article === 'a' && vowel) {{
                                violations.push({{ key, article, kind, cand, issue: 'vowel sound after a' }});
                            }}
                            if (article === 'an' && !vowel) {{
                                violations.push({{ key, article, kind, cand, issue: 'consonant sound after an' }});
                            }}
                        }}
                    }}
                }}
            }});
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            checkedA,
            checkedAn,
            missingKeys,
            violationCount: violations.length,
            sampleViolations: violations.slice(0, 15),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(
            res.returncode,
            0,
            f"Failed to import generated vocab bank for phonetic check:\n{res.stderr}",
        )
        data = res.json_data
        self.assertGreaterEqual(data["checkedA"], 19, "Expected >= 19 'a ' focus slots across corpus.")
        self.assertGreaterEqual(data["checkedAn"], 4, "Expected >= 4 'an ' focus slots across corpus.")
        self.assertEqual(data["missingKeys"], [], f"Missing a/an keys in allVocabTransforms: {data['missingKeys']}")
        self.assertEqual(
            data["violationCount"],
            0,
            f"Found {data['violationCount']} a/an phonetic violation(s): {data['sampleViolations']}",
        )

    def test_t2_f03_03_no_orphan_keys_in_all_vocab_transforms(self) -> None:
        """T2-F03-03: Every key in allVocabTransforms maps to an actual passage, sentence, and substring."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const byId = new Map([...mock2026SepG2Passages, ...textbookNeungyul2Passages].map(p => [p.id, p]));

        const keys = Object.keys(allVocab);
        const orphans = [];
        for (const key of keys) {{
            const firstColon = key.indexOf(':');
            const secondColon = key.indexOf(':', firstColon + 1);
            if (firstColon < 0 || secondColon < 0) {{
                orphans.push({{ key, reason: 'invalid key format' }});
                continue;
            }}
            const pid = key.slice(0, firstColon);
            const si = Number(key.slice(firstColon + 1, secondColon));
            const phrase = key.slice(secondColon + 1);
            const passage = byId.get(pid);
            if (!passage) {{
                orphans.push({{ key, reason: 'unknown passageId' }});
                continue;
            }}
            if (!Number.isInteger(si) || si < 0 || si >= passage.sentences.length) {{
                orphans.push({{ key, reason: 'invalid sentenceIndex' }});
                continue;
            }}
            if (!passage.sentences[si].en.includes(phrase)) {{
                orphans.push({{ key, reason: 'phrase not substring of sentence.en' }});
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            totalKeys: keys.length,
            orphanCount: orphans.length,
            sampleOrphans: orphans.slice(0, 10),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(
            res.returncode,
            0,
            f"Failed to import generated/index.ts for orphan-key check:\n{res.stderr}",
        )
        data = res.json_data
        self.assertGreaterEqual(data["totalKeys"], 339)
        self.assertEqual(
            data["orphanCount"],
            0,
            f"Found {data['orphanCount']} orphan key(s) in allVocabTransforms: {data['sampleOrphans']}",
        )

    def test_t2_f03_04_no_intra_entry_or_self_echo_duplicates(self) -> None:
        """T2-F03-04: Zero intra-entry duplicates across syn/ant/skew and zero self-echo of original phrase."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const keys = Object.keys(allVocab);
        const issues = [];
        for (const key of keys) {{
            const firstColon = key.indexOf(':');
            const secondColon = key.indexOf(':', firstColon + 1);
            const phrase = key.slice(secondColon + 1).trim().toLowerCase();
            const entry = allVocab[key];
            const syn = Array.isArray(entry?.syn) ? entry.syn : [];
            const ant = Array.isArray(entry?.ant) ? entry.ant : [];
            const skew = Array.isArray(entry?.skew) ? entry.skew : [];
            if (syn.length < 3 || ant.length < 3 || skew.length < 3) {{
                issues.push({{ key, reason: `under-populated counts syn=${{syn.length}},ant=${{ant.length}},skew=${{skew.length}}` }});
                continue;
            }}
            const allNorm = [...syn, ...ant, ...skew].map(s => String(s).trim().toLowerCase());
            if (new Set(allNorm).size !== allNorm.length) {{
                issues.push({{ key, reason: 'intra-entry duplicate across syn/ant/skew', allNorm }});
            }}
            if (allNorm.includes(phrase)) {{
                issues.push({{ key, reason: 'self-echo of original phrase', phrase }});
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            totalKeys: keys.length,
            issueCount: issues.length,
            sampleIssues: issues.slice(0, 10),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(
            res.returncode,
            0,
            f"Failed to import generated/index.ts for duplicate/self-echo check:\n{res.stderr}",
        )
        data = res.json_data
        self.assertGreaterEqual(data["totalKeys"], 339)
        self.assertEqual(
            data["issueCount"],
            0,
            f"Found {data['issueCount']} duplicate/self-echo issue(s): {data['sampleIssues']}",
        )

    def test_t2_f03_05_qa_gate_deterministic_across_consecutive_runs(self) -> None:
        """T2-F03-05: Two consecutive runs of scripts/validate-banks.mts exit 0 with identical bank counts."""
        script_path = Path(REPO_ROOT) / "scripts" / "validate-banks.mts"
        self.assertTrue(script_path.is_file(), f"Missing QA gate script: {script_path}")

        run1 = self.node_runner().run_ts_file(script_path, timeout=90.0)
        run2 = self.node_runner().run_ts_file(script_path, timeout=90.0)

        self.assertEqual(run1.returncode, 0, f"QA Gate run #1 failed (rc={run1.returncode}):\n{run1.stdout}\n{run1.stderr}")
        self.assertEqual(run2.returncode, 0, f"QA Gate run #2 failed (rc={run2.returncode}):\n{run2.stdout}\n{run2.stderr}")

        # Strip timing durations (e.g., '123ms', '0.45s') before comparing deterministic summary numbers
        def strip_timings(text: str) -> list[str]:
            cleaned = re.sub(r"\b\d+(?:\.\d+)?\s*(?:ms|s)\b", "<T>", text)
            return re.findall(r"\b\d+\b", cleaned)

        nums1 = strip_timings(run1.stdout)
        nums2 = strip_timings(run2.stdout)
        self.assertGreater(len(nums1), 0, "Expected numeric summary metrics from QA Gate stdout.")
        self.assertEqual(
            nums1,
            nums2,
            f"QA Gate produced non-deterministic counts between consecutive runs: run1={nums1} vs run2={nums2}",
        )
