"""Tier 2 E2E Boundary, Corner & Negative Tests — Features F-04, F-05, F-06 (15 tests).

Covers:
- T2-F04-01..05: Vocab transform candidate hygiene, skew global reuse cap, exact `an ` slots, capitalized slots, 100-run 28-section simulation
- T2-F05-01..05: `제목·주장` option/correct count invariants, trapType rules, duplicate/ID integrity, EN/KO language purity, length balance
- T2-F06-01..05: Level Test zero overlap, all-`모름` -> 5등급, all-correct -> 1등급, no duplicate phrases per run, `다시 테스트` reset
"""

from __future__ import annotations

import re

from playwright.sync_api import Locator, Page

from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    NodeRunner,
    enter_app_as_guest,
    open_vocab_modal,
)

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


def _open_level_test_tab(page: Page) -> Locator:
    dialog = open_vocab_modal(page)
    test_tab = dialog.get_by_role("tab", name=re.compile(r"수준\s*테스트"))
    if test_tab.count() > 0:
        test_tab.first.click()
    dialog.locator(".ltest, .ltest-done").first.wait_for(state="visible", timeout=5000)
    return dialog


# ---------------------------------------------------------------------------
# Feature F-04 Boundary & Negative Tests (T2-F04-01..05)
# ---------------------------------------------------------------------------


class TestT2F04VocabBankBoundary(E2ETestCase):
    """T2-F04-01..05: Generated Vocab Transform bank boundary, phonetic, casing, and simulation checks."""

    def test_t2_f04_01_zero_empty_corrupted_or_double_space_candidates(self) -> None:
        """T2-F04-01: Zero empty strings, untrimmed edges, double spaces, or stray trailing punctuation in candidates."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const keys = Object.keys(allVocab);
        let candidateTotal = 0;
        const bad = [];
        for (const key of keys) {{
            const firstColon = key.indexOf(':');
            const secondColon = key.indexOf(':', firstColon + 1);
            const phrase = key.slice(secondColon + 1);
            const phraseEndsPunct = /[.,;:!?]$/.test(phrase);
            const entry = allVocab[key];
            for (const kind of ['syn', 'ant', 'skew']) {{
                const arr = Array.isArray(entry?.[kind]) ? entry[kind] : [];
                for (const s of arr) {{
                    candidateTotal++;
                    const isStr = typeof s === 'string';
                    const trimmed = isStr && s === s.trim();
                    const minLen = isStr && s.length >= 2;
                    const noDoubleSpace = isStr && !/\\s{{2,}}/.test(s);
                    const noStrayPunct = isStr && (phraseEndsPunct || !/[.,;:!?]$/.test(s));
                    if (!isStr || !trimmed || !minLen || !noDoubleSpace || !noStrayPunct) {{
                        bad.push({{ key, kind, value: s, trimmed, minLen, noDoubleSpace, noStrayPunct }});
                    }}
                }}
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            entryCount: keys.length,
            candidateTotal,
            badCount: bad.length,
            sample: bad.slice(0, 12),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated vocab bank:\n{res.stderr}")
        data = res.json_data
        self.assertGreaterEqual(data["entryCount"], 339)
        self.assertGreaterEqual(data["candidateTotal"], 3051)
        self.assertEqual(
            data["badCount"],
            0,
            f"Found {data['badCount']} malformed vocab candidate(s): {data['sample']}",
        )

    def test_t2_f04_02_overused_skew_words_within_global_cap(self) -> None:
        """T2-F04-02: Zero banned/previously-overused skew words exceed global cap <= 4 (and global max <= 4)."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const freq = new Map();
        for (const entry of Object.values(allVocab)) {{
            for (const w of (entry?.skew || [])) {{
                const norm = String(w).trim().toLowerCase();
                freq.set(norm, (freq.get(norm) || 0) + 1);
            }}
        }}
        const watchlist = [
            'umbrella', 'banana', 'sandwich', 'luggage', 'edible',
            'humidity', 'furniture', 'altitude', 'wooden', 'coastal',
            'salty', 'magnetic', 'waterproof'
        ];
        const watchCounts = Object.fromEntries(watchlist.map(w => [w, freq.get(w) || 0]));
        const offenders = Array.from(freq.entries())
            .filter(([, c]) => c > 4)
            .sort((a, b) => b[1] - a[1]);
        const maxCount = offenders.length > 0 ? offenders[0][1] : Math.max(0, ...freq.values());
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            uniqueSkewWords: freq.size,
            maxCount,
            watchCounts,
            offenderCount: offenders.length,
            topOffenders: offenders.slice(0, 15),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated vocab bank:\n{res.stderr}")
        data = res.json_data
        self.assertGreater(data["uniqueSkewWords"], 100)
        for word, count in data["watchCounts"].items():
            self.assertLessEqual(
                count,
                4,
                f"Overused skew word {word!r} appears {count} times globally (max allowed: 4).",
            )
        self.assertEqual(
            data["offenderCount"],
            0,
            f"Found {data['offenderCount']} skew word(s) exceeding global cap <= 4 (max={data['maxCount']}): "
            f"{data['topOffenders']}",
        )

    def test_t2_f04_03_exact_an_slots_vowel_sound_boundary(self) -> None:
        """T2-F04-03: All 4 exact 'an ' slots have >=9 candidates and 100% start with a vowel sound."""
        script = f"""
        {_PHONETIC_TS_HELPER}
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const targetKeys = [
            'mock-2026-09-21:1:agenda',
            'tb-neungyul-2-l2:33:informal',
            'tb-neungyul-2-l2:40:unfamiliar',
            'tb-neungyul-2-l4:11:alarming',
        ];
        const results = [];
        const errors = [];
        for (const key of targetKeys) {{
            const entry = allVocab[key];
            if (!entry) {{
                errors.push({{ key, issue: 'missing key in allVocabTransforms' }});
                continue;
            }}
            const syn = entry.syn || [];
            const ant = entry.ant || [];
            const skew = entry.skew || [];
            const total = syn.length + ant.length + skew.length;
            results.push({{ key, syn: syn.length, ant: ant.length, skew: skew.length, total }});
            if (syn.length < 3 || ant.length < 3 || skew.length < 3) {{
                errors.push({{ key, issue: `insufficient candidates syn=${{syn.length}},ant=${{ant.length}},skew=${{skew.length}}` }});
            }}
            for (const kind of ['syn', 'ant', 'skew']) {{
                for (const cand of (entry[kind] || [])) {{
                    if (!startsWithVowelSound(cand)) {{
                        errors.push({{ key, kind, cand, issue: 'must start with vowel sound after an' }});
                    }}
                }}
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{ results, errors }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated vocab bank:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(
            data["errors"],
            [],
            f"Exact 'an ' slot vowel-sound boundary violations: {data['errors']}",
        )
        self.assertEqual(len(data["results"]), 4)

    def test_t2_f04_04_sentence_initial_capitalized_phrases_casing_boundary(self) -> None:
        """T2-F04-04: All 16+ capitalized focus phrases have 100% of syn/ant/skew candidates starting with [A-Z]."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;
        const allPassages = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];

        let capSlots = 0;
        const missing = [];
        const badCase = [];
        for (const p of allPassages) {{
            p.sentences.forEach((s, si) => {{
                for (const f of s.focus) {{
                    if (!/^[A-Z]/.test(f.phrase)) continue;
                    capSlots++;
                    const key = `${{p.id}}:${{si}}:${{f.phrase}}`;
                    const entry = allVocab[key];
                    if (!entry) {{
                        missing.push(key);
                        continue;
                    }}
                    for (const kind of ['syn', 'ant', 'skew']) {{
                        for (const cand of (entry[kind] || [])) {{
                            if (!/^[A-Z]/.test(String(cand).trim())) {{
                                badCase.push({{ key, kind, cand }});
                            }}
                        }}
                    }}
                }}
            }});
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            capSlots,
            missing,
            badCount: badCase.length,
            sampleBad: badCase.slice(0, 15),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated vocab bank:\n{res.stderr}")
        data = res.json_data
        self.assertGreaterEqual(data["capSlots"], 16, "Expected >= 16 capitalized focus slots across corpus.")
        self.assertEqual(data["missing"], [], f"Missing capitalized focus keys: {data['missing']}")
        self.assertEqual(
            data["badCount"],
            0,
            f"Found {data['badCount']} lowercase candidate(s) for capitalized focus phrases: {data['sampleBad']}",
        )

    def test_t2_f04_05_simulated_100_run_vocab_build_all_28_sections(self) -> None:
        """T2-F04-05: 100 simulated vocab-question builds across all 28 sections (grades 1, 4, 5) yield >=1 slot each."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const {{ getPassageSections, isTransformEligible }} = await import('./src/lib/fsrsPipelines.ts');
        const gen = await import('./src/content/generated/index.ts');
        const allVocab = gen.allVocabTransforms;

        const allPassages = [...mock2026SepG2Passages, ...textbookNeungyul2Passages];
        const sections = [];
        allPassages.forEach((p, pi) => {{
            sections.push(...getPassageSections(p, pi));
        }});

        // Deterministic PRNG (Mulberry32)
        let seed = 0x20260902;
        function rand() {{
            seed |= 0;
            seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }}

        const kinds = ['syn', 'ant', 'skew'];
        const grades = [1, 4, 5];
        const failures = [];
        let totalRuns = 0;
        let minSlots = Infinity;

        for (let run = 0; run < 100; run++) {{
            const g = grades[run % grades.length];
            for (const sec of sections) {{
                totalRuns++;
                const slots = [];
                sec.sentences.forEach((sent, localIdx) => {{
                    const globalIdx = sec.startIndex + localIdx;
                    const eligible = sent.focus.filter(f => isTransformEligible(f, g));
                    if (eligible.length === 0) return;
                    const picked = eligible[Math.floor(rand() * eligible.length)];
                    const key = `${{sec.passageId}}:${{globalIdx}}:${{picked.phrase}}`;
                    const entry = allVocab[key];
                    if (!entry) {{
                        failures.push({{ run, grade: g, sectionId: sec.sectionId, key, issue: 'missing entry' }});
                        return;
                    }}
                    const kind = kinds[Math.floor(rand() * kinds.length)];
                    const pool = entry[kind] || [];
                    if (pool.length < 3) {{
                        failures.push({{ run, grade: g, sectionId: sec.sectionId, key, kind, issue: 'pool < 3' }});
                        return;
                    }}
                    const chosen = pool[Math.floor(rand() * pool.length)];
                    slots.push({{ localIdx, original: picked.phrase, display: chosen, kind }});
                }});
                if (slots.length < 1) {{
                    failures.push({{ run, grade: g, sectionId: sec.sectionId, issue: '0 slots produced' }});
                }}
                if (slots.length > sec.sentences.length) {{
                    failures.push({{ run, grade: g, sectionId: sec.sectionId, issue: 'more than 1 slot per sentence' }});
                }}
                if (slots.length < minSlots) minSlots = slots.length;
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            sectionCount: sections.length,
            totalRuns,
            minSlots,
            failureCount: failures.length,
            sampleFailures: failures.slice(0, 10),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Vocab simulation failed:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["sectionCount"], 28, "Expected exact 28 practice sections (21 mock + 7 textbook).")
        self.assertEqual(data["totalRuns"], 2800)
        self.assertGreaterEqual(data["minSlots"], 1)
        self.assertEqual(
            data["failureCount"],
            0,
            f"Simulated 100-run vocab build encountered {data['failureCount']} failure(s): {data['sampleFailures']}",
        )


# ---------------------------------------------------------------------------
# Feature F-05 Boundary & Negative Tests (T2-F05-01..05)
# ---------------------------------------------------------------------------


class TestT2F05TitleBankBoundary(E2ETestCase):
    """T2-F05-01..05: Generated `제목·주장` bank structural, trap, ID, language, and length-balance bounds."""

    def test_t2_f05_01_exact_5_options_and_1_correct_across_all_218_items(self) -> None:
        """T2-F05-01: Zero '제목·주장' items with != 5 options or != 1 correct option across all 218 items."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const mock = gen.titleBankMock;
        const tb = gen.titleBankTextbook;
        const all = gen.allTitleQuestions;
        const bad = [];
        for (const item of all) {{
            const opts = Array.isArray(item.options) ? item.options : [];
            const correctCount = opts.filter(o => o && o.isCorrect === true).length;
            const wrongCount = opts.filter(o => o && o.isCorrect === false).length;
            if (opts.length !== 5 || correctCount !== 1 || wrongCount !== 4) {{
                bad.push({{ id: item.id, optLen: opts.length, correctCount, wrongCount }});
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            mockLen: mock.length,
            tbLen: tb.length,
            allLen: all.length,
            badCount: bad.length,
            sampleBad: bad.slice(0, 10),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated title banks:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["mockLen"], 210, f"Expected 210 mock '제목·주장' items, got {data['mockLen']}")
        self.assertEqual(data["tbLen"], 8, f"Expected 8 textbook '제목·주장' items (4:10 ratio), got {data['tbLen']}")
        self.assertEqual(data["allLen"], 218, f"Expected 218 total '제목·주장' items, got {data['allLen']}")
        self.assertEqual(
            data["badCount"],
            0,
            f"Found {data['badCount']} item(s) violating 5-option / 1-correct invariant: {data['sampleBad']}",
        )

    def test_t2_f05_02_trap_type_presence_on_distractors_and_absence_on_correct(self) -> None:
        """T2-F05-02: Correct option has no trapType; all 4 distractors cover all 4 distinct trapTypes + Korean reasons."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const allowed = new Set(['too-narrow', 'too-broad', 'polarity-flip', 'topic-drift']);
        const issues = [];
        for (const item of gen.allTitleQuestions) {{
            const opts = item.options || [];
            const correct = opts.find(o => o.isCorrect === true);
            const wrongs = opts.filter(o => o.isCorrect === false);
            if (!correct) {{
                issues.push({{ id: item.id, issue: 'missing correct option' }});
                continue;
            }}
            if (correct.trapType !== undefined) {{
                issues.push({{ id: item.id, issue: `correct option has trapType=${{correct.trapType}}` }});
            }}
            if (typeof correct.reason !== 'string' || !/[가-힣]/.test(correct.reason)) {{
                issues.push({{ id: item.id, issue: 'correct option missing Korean reason' }});
            }}
            const seenTraps = new Set();
            for (const w of wrongs) {{
                if (!allowed.has(w.trapType)) {{
                    issues.push({{ id: item.id, issue: `invalid distractor trapType=${{w.trapType}}` }});
                }} else {{
                    seenTraps.add(w.trapType);
                }}
                if (typeof w.reason !== 'string' || !/[가-힣]/.test(w.reason)) {{
                    issues.push({{ id: item.id, issue: `distractor (${{w.trapType}}) missing Korean reason` }});
                }}
            }}
            if (seenTraps.size !== 4) {{
                issues.push({{ id: item.id, issue: `expected all 4 distinct trap types, got ${{Array.from(seenTraps).join(',')}}` }});
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            total: gen.allTitleQuestions.length,
            issueCount: issues.length,
            sample: issues.slice(0, 12),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated title bank:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["total"], 218)
        self.assertEqual(
            data["issueCount"],
            0,
            f"Found {data['issueCount']} trapType/reason contract violation(s): {data['sample']}",
        )

    def test_t2_f05_03_zero_duplicate_options_and_valid_passage_ids(self) -> None:
        """T2-F05-03: Unique item IDs, valid passageIds in corpus, and 5 unique option texts per item."""
        script = f"""
        const {{ mock2026SepG2Passages }} = await import('./src/content/mock2026SepG2.ts');
        const {{ textbookNeungyul2Passages }} = await import('./src/content/textbookNeungyul2.ts');
        const gen = await import('./src/content/generated/index.ts');
        const validIds = new Set([...mock2026SepG2Passages, ...textbookNeungyul2Passages].map(p => p.id));
        const seenItemIds = new Set();
        const issues = [];
        for (const item of gen.allTitleQuestions) {{
            if (seenItemIds.has(item.id)) {{
                issues.push({{ id: item.id, issue: 'duplicate question id' }});
            }}
            seenItemIds.add(item.id);
            if (!validIds.has(item.passageId)) {{
                issues.push({{ id: item.id, issue: `unknown passageId=${{item.passageId}}` }});
            }}
            const normTexts = (item.options || []).map(o => String(o.text || '').trim().toLowerCase());
            if (normTexts.some(t => t.length === 0)) {{
                issues.push({{ id: item.id, issue: 'empty option text' }});
            }}
            if (new Set(normTexts).size !== 5) {{
                issues.push({{ id: item.id, issue: 'duplicate option text within question', normTexts }});
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            total: gen.allTitleQuestions.length,
            uniqueIds: seenItemIds.size,
            issueCount: issues.length,
            sample: issues.slice(0, 10),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated title bank:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["total"], 218)
        self.assertEqual(data["uniqueIds"], 218)
        self.assertEqual(data["issueCount"], 0, f"Found {data['issueCount']} ID/option integrity issue(s): {data['sample']}")

    def test_t2_f05_04_language_purity_en_vs_ko_title_options(self) -> None:
        """T2-F05-04: EN '제목·주장' options contain Latin text with zero Hangul; KO options contain Hangul."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const issues = [];
        let enCount = 0;
        let koCount = 0;
        for (const item of gen.allTitleQuestions) {{
            if (item.lang === 'en') {{
                enCount++;
                for (const opt of item.options) {{
                    const t = String(opt.text || '');
                    if (/[가-힣]/.test(t) || !/[A-Za-z]{{2,}}/.test(t)) {{
                        issues.push({{ id: item.id, lang: 'en', text: t }});
                    }}
                }}
            }} else if (item.lang === 'ko') {{
                koCount++;
                for (const opt of item.options) {{
                    const t = String(opt.text || '');
                    if (!/[가-힣]/.test(t)) {{
                        issues.push({{ id: item.id, lang: 'ko', text: t }});
                    }}
                }}
            }} else {{
                issues.push({{ id: item.id, lang: item.lang, issue: 'invalid lang' }});
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            enCount,
            koCount,
            issueCount: issues.length,
            sample: issues.slice(0, 12),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated title bank:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["enCount"], 109, "Expected 105 mock + 4 textbook = 109 EN '제목·주장' items.")
        self.assertEqual(data["koCount"], 109, "Expected 105 mock + 4 textbook = 109 KO '제목·주장' items.")
        self.assertEqual(
            data["issueCount"],
            0,
            f"Found {data['issueCount']} language-purity violation(s): {data['sample']}",
        )

    def test_t2_f05_05_length_balance_correct_not_always_longest(self) -> None:
        """T2-F05-05: Across all 218 items, strictly-longest correct option ratio must be < 50% (no length-bias cheat)."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        let strictlyLongest = 0;
        let strictlyShortest = 0;
        const total = gen.allTitleQuestions.length;
        for (const item of gen.allTitleQuestions) {{
            const correct = item.options.find(o => o.isCorrect);
            const wrongs = item.options.filter(o => !o.isCorrect);
            const cLen = String(correct?.text || '').trim().length;
            const maxWrong = Math.max(...wrongs.map(o => String(o.text || '').trim().length));
            const minWrong = Math.min(...wrongs.map(o => String(o.text || '').trim().length));
            if (cLen > maxWrong) strictlyLongest++;
            if (cLen < minWrong) strictlyShortest++;
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            total,
            strictlyLongest,
            strictlyShortest,
            longestRatio: total > 0 ? strictlyLongest / total : 1,
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated title bank:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["total"], 218)
        self.assertLess(
            data["longestRatio"],
            0.50,
            f"Length bias detected in '제목·주장' bank: correct option is strictly the longest in "
            f"{data['strictlyLongest']}/{data['total']} ({data['longestRatio']:.1%}) items (must be < 50%).",
        )


# ---------------------------------------------------------------------------
# Feature F-06 Boundary & Negative Tests (T2-F06-01..05)
# ---------------------------------------------------------------------------


class TestT2F06LevelTestBoundary(E2ETestCase):
    """T2-F06-01..05: Adaptive Level Test overlap checks, 5등급/1등급 convergence, uniqueness, restart."""

    def test_t2_f06_01_level_test_zero_overlap_between_answer_and_distractors(self) -> None:
        """T2-F06-01: Zero normalized/gloss overlap between answer and 3 distractors across all 100 items."""
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const bank = gen.levelTestBank;
        const norm = (s) => String(s || '').trim().replace(/\\s+/g, ' ').toLowerCase();
        const splitGlosses = (s) => norm(s).split(/[,;/·]+/).map(x => x.trim()).filter(Boolean);
        const issues = [];
        for (const q of bank) {{
            const ans = norm(q.answer);
            const dists = Array.isArray(q.distractors) ? q.distractors : [];
            if (!ans || !/[가-힣]/.test(q.answer)) {{
                issues.push({{ id: q.id, issue: 'invalid Korean answer', answer: q.answer }});
            }}
            if (dists.length !== 3) {{
                issues.push({{ id: q.id, issue: `expected 3 distractors, got ${{dists.length}}` }});
                continue;
            }}
            const normDists = dists.map(norm);
            if (normDists.some(d => !d || !/[가-힣]/.test(d))) {{
                issues.push({{ id: q.id, issue: 'non-Korean or empty distractor', dists }});
            }}
            if (new Set(normDists).size !== 3) {{
                issues.push({{ id: q.id, issue: 'duplicate distractors', dists }});
            }}
            if (normDists.includes(ans)) {{
                issues.push({{ id: q.id, issue: 'answer duplicated in distractors', answer: q.answer, dists }});
            }}
            const ansTokens = new Set(splitGlosses(q.answer));
            for (const d of dists) {{
                const dTokens = splitGlosses(d);
                if (dTokens.some(t => t.length >= 2 && ansTokens.has(t))) {{
                    issues.push({{ id: q.id, issue: 'gloss token overlap with answer', answer: q.answer, distractor: d }});
                }}
            }}
        }}
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{
            total: bank.length,
            issueCount: issues.length,
            sample: issues.slice(0, 12),
        }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(res.returncode, 0, f"Failed to import generated levelTestBank:\n{res.stderr}")
        data = res.json_data
        self.assertEqual(data["total"], 100, f"Expected exact 100 level test items, got {data['total']}")
        self.assertEqual(
            data["issueCount"],
            0,
            f"Found {data['issueCount']} answer/distractor overlap violation(s): {data['sample']}",
        )

    def test_t2_f06_02_level_test_all_idk_converges_to_grade5(self) -> None:
        """T2-F06-02: Clicking '모름' on all 10 Level Test questions converges strictly to '5등급'."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        dialog = _open_level_test_tab(page)
        self.assertRegex(
            dialog.inner_text(),
            r"문항\s*1\s*/\s*10",
            "Level Test must start at '문항 1 / 10'.",
        )

        for step in range(1, 11):
            idk_btn = dialog.get_by_role("button", name=re.compile(r"모름"))
            self.assertGreater(idk_btn.count(), 0, f"Missing '모름' button on step {step}/10.")
            idk_btn.first.click()

        done_box = dialog.locator(".ltest-done")
        done_box.wait_for(state="visible", timeout=5000)
        done_text = done_box.inner_text()
        self.assertIn("진단 완료", done_text)
        grade_text = done_box.locator(".ltest-grade").inner_text().strip()
        self.assertEqual(
            grade_text,
            "5등급",
            f"Answering '모름' 10 consecutive times must recommend '5등급', got {grade_text!r}.",
        )

    def test_t2_f06_03_level_test_all_correct_converges_to_grade1(self) -> None:
        """T2-F06-03: Selecting the exact curated answer for all 10 questions converges strictly to '1등급'."""
        # Load authoritative answer map from generated levelTestBank (F-06 + F-07 contract)
        script = f"""
        const gen = await import('./src/content/generated/index.ts');
        const map = Object.fromEntries(gen.levelTestBank.map(q => [q.phrase.trim().toLowerCase(), q.answer]));
        console.log({NodeRunner.JSON_SENTINEL!r} + JSON.stringify({{ count: gen.levelTestBank.length, map }}));
        """
        res = self.node_runner().eval_ts(script)
        self.assertEqual(
            res.returncode,
            0,
            f"F-06/F-07 requirement not met: failed to load curated levelTestBank from generated/index.ts:\n{res.stderr}",
        )
        bank_data = res.json_data
        self.assertEqual(bank_data["count"], 100)
        answer_map: dict[str, str] = bank_data["map"]

        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        dialog = _open_level_test_tab(page)
        for step in range(1, 11):
            word = dialog.locator(".ltest-word").inner_text().strip()
            expected_answer = answer_map.get(word.lower())
            self.assertIsNotNone(
                expected_answer,
                f"Level Test step {step}/10 displayed phrase {word!r} which is NOT in curated levelTestBank "
                "(VocabManagerModal must source questions from generated levelTestBank).",
            )
            assert expected_answer is not None
            opt_btns = dialog.locator(".ltest-opts button.opt:not(.idk)")
            self.assertEqual(opt_btns.count(), 4, f"Expected 4 meaning options on step {step}/10.")
            clicked = False
            for idx in range(4):
                btn = opt_btns.nth(idx)
                span_txt = btn.locator("span").inner_text().strip()
                if span_txt == expected_answer:
                    btn.click()
                    clicked = True
                    break
            self.assertTrue(
                clicked,
                f"Step {step}/10 ({word!r}): curated answer {expected_answer!r} not found among rendered choices.",
            )

        done_box = dialog.locator(".ltest-done")
        done_box.wait_for(state="visible", timeout=5000)
        grade_text = done_box.locator(".ltest-grade").inner_text().strip()
        self.assertEqual(
            grade_text,
            "1등급",
            f"Answering all 10 curated questions correctly must recommend '1등급', got {grade_text!r}.",
        )

    def test_t2_f06_04_level_test_no_duplicate_phrases_in_single_run(self) -> None:
        """T2-F06-04: Collecting all 10 .ltest-word phrases in one run yields 10 unique phrases."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        dialog = _open_level_test_tab(page)
        phrases: list[str] = []
        for step in range(1, 11):
            word = dialog.locator(".ltest-word").inner_text().strip()
            self.assertTrue(len(word) > 0, f"Empty .ltest-word on step {step}/10.")
            phrases.append(word)
            # Alternate first choice and '모름' to explore around mid grades as well
            if step % 2 == 0:
                dialog.get_by_role("button", name=re.compile(r"모름")).first.click()
            else:
                dialog.locator(".ltest-opts button.opt:not(.idk)").first.click()

        dialog.locator(".ltest-done").wait_for(state="visible", timeout=5000)
        norm_phrases = [p.lower() for p in phrases]
        self.assertEqual(
            len(set(norm_phrases)),
            10,
            f"Duplicate phrase(s) appeared within a single 10-question Level Test run: {phrases}",
        )

    def test_t2_f06_05_level_test_restart_resets_to_q1_grade3(self) -> None:
        """T2-F06-05: Clicking '다시 테스트' after completion resets cleanly to '문항 1 / 10' at '3등급'."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        dialog = _open_level_test_tab(page)
        for _ in range(10):
            dialog.get_by_role("button", name=re.compile(r"모름")).first.click()

        dialog.locator(".ltest-done").wait_for(state="visible", timeout=5000)
        dialog.get_by_role("button", name=re.compile(r"다시\s*테스트")).click()

        dialog.locator(".ltest").wait_for(state="visible", timeout=5000)
        meta_text = dialog.locator(".ltest-meta").inner_text()
        self.assertRegex(
            meta_text,
            r"문항\s*1\s*/\s*10",
            f"After '다시 테스트', expected '문항 1 / 10', got: {meta_text!r}",
        )
        self.assertRegex(
            meta_text,
            r"3등급",
            f"After '다시 테스트', expected starting difficulty '3등급', got: {meta_text!r}",
        )
