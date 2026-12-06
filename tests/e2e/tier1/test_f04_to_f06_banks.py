"""Tier 1 E2E Tests: F-04 (Vocab Transform Banks), F-05 (제목·주장 Banks), F-06 (Level Test Bank & UI).

Covers 15 isolated happy-path tests:
- T1-F04-01..05 (F-04)
- T1-F05-01..05 (F-05)
- T1-F06-01..05 (F-06)
"""

from __future__ import annotations

import json
import re
from typing import Any

from playwright.sync_api import Locator, Page

from tests.e2e.conftest import E2ETestCase
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    NodeRunner,
    dismiss_tutorial_if_open,
    enter_app_as_guest,
    open_vocab_modal,
)


def _eval_generated_json(runner: NodeRunner, body: str, include_corpus: bool = False) -> Any:
    corpus_imports = (
        """
  const mockMod = await import('./src/content/mock2026SepG2.ts');
  const tbMod = await import('./src/content/textbookNeungyul2.ts');
  const mockPassages = mockMod.mock2026SepG2Passages;
  const textbookPassages = tbMod.textbookNeungyul2Passages;
"""
        if include_corpus
        else ""
    )
    script = f"""
const SENTINEL = {json.dumps(NodeRunner.JSON_SENTINEL)};
try {{
{corpus_imports}
  const gen = await import('./src/content/generated/index.ts');
  {body}
}} catch (err) {{
  console.log(SENTINEL + JSON.stringify({{ __importError: String(err && err.stack ? err.stack : err) }}));
  process.exit(0);
}}
"""
    res = runner.eval_ts(script, timeout=45.0)
    if res.returncode != 0 or not isinstance(res.json_data, dict):
        raise AssertionError(
            f"Node evaluation of src/content/generated/index.ts failed (rc={res.returncode}).\n"
            f"stdout={res.stdout[:800]}\nstderr={res.stderr[:800]}"
        )
    if "__importError" in res.json_data:
        raise AssertionError(
            "Required generated problem bank module 'src/content/generated/index.ts' could not be imported "
            f"(M2 content generation contract): {res.json_data['__importError']}"
        )
    return res.json_data


def _nav_button(page: Page, name: str) -> Locator:
    return page.get_by_role("navigation", name="주요 메뉴").get_by_role("button", name=name)


class TestTier1F04VocabTransformBanks(E2ETestCase):
    """F-04: Mass Gen — Vocab Transform Banks (Mock + Textbook) (T1-F04-01..05)."""

    def test_t1_f04_01_mock_vocab_bank_covers_all_mock_focus_units(self) -> None:
        """T1-F04-01: vocabTransformsMock covers 100% of >=229 mock focus units (>=2,061 candidates)."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.vocabTransformsMock;
if (!bank || typeof bank !== 'object') {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'vocabTransformsMock' }));
  process.exit(0);
}
const missingKeys = [];
let focusCount = 0;
let candidateCount = 0;
for (const p of mockPassages) {
  for (let si = 0; si < p.sentences.length; si++) {
    for (const f of (p.sentences[si].focus || [])) {
      focusCount++;
      const key = `${p.id}:${si}:${f.phrase}`;
      const entry = bank[key];
      if (!entry) {
        missingKeys.push(key);
      } else {
        candidateCount += (entry.syn?.length || 0) + (entry.ant?.length || 0) + (entry.skew?.length || 0);
      }
    }
  }
}
console.log(SENTINEL + JSON.stringify({
  focusCount,
  bankSize: Object.keys(bank).length,
  missingCount: missingKeys.length,
  missingSample: missingKeys.slice(0, 10),
  candidateCount,
}));
""",
            include_corpus=True,
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export vocabTransformsMock.")
        self.assertGreaterEqual(data["focusCount"], 229, f"Expected >= 229 mock focus units, got {data['focusCount']}.")
        self.assertEqual(
            data["missingCount"],
            0,
            f"vocabTransformsMock must cover 100% of mock focus units; missing {data['missingCount']}: {data['missingSample']}",
        )
        self.assertGreaterEqual(
            data["candidateCount"],
            2061,
            f"Mock vocab bank must contain >= 2,061 candidates (229 × 9), got {data['candidateCount']}.",
        )

    def test_t1_f04_02_textbook_vocab_bank_covers_all_textbook_focus_units(self) -> None:
        """T1-F04-02: vocabTransformsTextbook covers 100% of >=110 textbook focus units (>=990 candidates)."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.vocabTransformsTextbook;
if (!bank || typeof bank !== 'object') {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'vocabTransformsTextbook' }));
  process.exit(0);
}
const missingKeys = [];
let focusCount = 0;
let candidateCount = 0;
for (const p of textbookPassages) {
  for (let si = 0; si < p.sentences.length; si++) {
    for (const f of (p.sentences[si].focus || [])) {
      focusCount++;
      const key = `${p.id}:${si}:${f.phrase}`;
      const entry = bank[key];
      if (!entry) {
        missingKeys.push(key);
      } else {
        candidateCount += (entry.syn?.length || 0) + (entry.ant?.length || 0) + (entry.skew?.length || 0);
      }
    }
  }
}
console.log(SENTINEL + JSON.stringify({
  focusCount,
  bankSize: Object.keys(bank).length,
  missingCount: missingKeys.length,
  missingSample: missingKeys.slice(0, 10),
  candidateCount,
}));
""",
            include_corpus=True,
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export vocabTransformsTextbook.")
        self.assertGreaterEqual(data["focusCount"], 110, f"Expected >= 110 textbook focus units, got {data['focusCount']}.")
        self.assertEqual(
            data["missingCount"],
            0,
            f"vocabTransformsTextbook must cover 100% of textbook focus units; "
            f"missing {data['missingCount']}: {data['missingSample']}",
        )
        self.assertGreaterEqual(
            data["candidateCount"],
            990,
            f"Textbook vocab bank must contain >= 990 candidates (110 × 9), got {data['candidateCount']}.",
        )

    def test_t1_f04_03_combined_vocab_bank_volume_and_three_per_kind(self) -> None:
        """T1-F04-03: allVocabTransforms has >=3,051 candidates, >=3 syn/ant/skew per entry, zero duplicates/self-echo."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.allVocabTransforms;
if (!bank || typeof bank !== 'object') {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'allVocabTransforms' }));
  process.exit(0);
}
const keys = Object.keys(bank);
let totalCandidates = 0;
const underfilled = [];
const selfEcho = [];
const intraDupes = [];
for (const key of keys) {
  const entry = bank[key];
  const parts = key.split(':');
  const phrase = parts.slice(2).join(':').trim().toLowerCase();
  const syn = Array.isArray(entry?.syn) ? entry.syn : [];
  const ant = Array.isArray(entry?.ant) ? entry.ant : [];
  const skew = Array.isArray(entry?.skew) ? entry.skew : [];
  totalCandidates += syn.length + ant.length + skew.length;
  if (syn.length < 3 || ant.length < 3 || skew.length < 3) {
    underfilled.push(`${key} (syn=${syn.length},ant=${ant.length},skew=${skew.length})`);
  }
  const all = [...syn, ...ant, ...skew].map(s => String(s).trim().toLowerCase());
  if (all.includes(phrase)) {
    selfEcho.push(key);
  }
  if (new Set(all).size !== all.length) {
    intraDupes.push(key);
  }
}
console.log(SENTINEL + JSON.stringify({
  entryCount: keys.length,
  totalCandidates,
  underfilledCount: underfilled.length,
  underfilledSample: underfilled.slice(0, 10),
  selfEchoCount: selfEcho.length,
  selfEchoSample: selfEcho.slice(0, 10),
  intraDupesCount: intraDupes.length,
  intraDupesSample: intraDupes.slice(0, 10),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export allVocabTransforms.")
        self.assertGreaterEqual(data["entryCount"], 339, f"Expected >= 339 entries, got {data['entryCount']}.")
        self.assertGreaterEqual(
            data["totalCandidates"],
            3051,
            f"Combined vocab bank must have >= 3,051 candidates, got {data['totalCandidates']}.",
        )
        self.assertEqual(
            data["underfilledCount"],
            0,
            f"Every vocab entry must have >= 3 syn, >= 3 ant, >= 3 skew; "
            f"{data['underfilledCount']} underfilled: {data['underfilledSample']}",
        )
        self.assertEqual(
            data["selfEchoCount"],
            0,
            f"No candidate may equal the original phrase (case-insensitive); {data['selfEchoCount']}: {data['selfEchoSample']}",
        )
        self.assertEqual(
            data["intraDupesCount"],
            0,
            f"No duplicate candidates allowed within an entry; {data['intraDupesCount']}: {data['intraDupesSample']}",
        )

    def test_t1_f04_04_vocab_phonetic_article_and_capitalization_fit(self) -> None:
        """T1-F04-04: 100% of a/an article slots pass phonetic check and capitalized slots preserve initial uppercase."""
        data = _eval_generated_json(
            self.node_runner(),
            r"""
const bank = gen.allVocabTransforms;
if (!bank || typeof bank !== 'object') {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'allVocabTransforms' }));
  process.exit(0);
}

const SILENT_H_VOWEL_PREFIXES = [
  'honest', 'honor', 'honour', 'hour', 'heir', 'heiress', 'heirloom',
];
const CONSONANT_SOUND_VOWEL_WORDS = [
  'unique', 'uniquely', 'uniqueness',
  'university', 'universities', 'universal', 'universally', 'universe',
  'uniform', 'uniforms', 'uniformly', 'uniformity',
  'unit', 'units', 'unite', 'united', 'uniting', 'unity', 'unify', 'unified', 'unifying',
  'unilateral', 'unilaterally', 'union', 'unions',
  'use', 'used', 'user', 'users', 'useful', 'usefully', 'usefulness', 'useless', 'usage',
  'usual', 'usually', 'utensil', 'utensils', 'utility', 'utilities', 'utilize', 'utilized', 'utilizing',
  'utopia', 'utopian', 'ubiquitous', 'ubiquity', 'ukulele', 'uranium', 'urinary',
  'european', 'europeans', 'euro', 'euros', 'eulogy', 'euphemism', 'euphoria', 'euphoric',
  'one', 'once', 'oneness', 'ouija',
];
const VOWEL_SOUND_ACRONYM_LETTERS = new Set(['A', 'E', 'F', 'H', 'I', 'L', 'M', 'N', 'O', 'R', 'S', 'X']);

function startsWithVowelSound(raw) {
  const cleaned = String(raw || '').trim().replace(/^["'“‘(\[]+/, '');
  if (!cleaned) return false;
  const firstToken = cleaned.split(/[\s-]+/)[0];
  if (!firstToken) return false;
  // All-caps acronym (e.g. MBA, LED, X-ray, NGO) — exclude UFO (starts with U -> /ju:/)
  if (/^[A-Z]{2,}$/.test(firstToken)) {
    return VOWEL_SOUND_ACRONYM_LETTERS.has(firstToken[0]);
  }
  const lower = firstToken.toLowerCase().replace(/[^a-z]/g, '');
  if (!lower) return false;
  for (const p of SILENT_H_VOWEL_PREFIXES) {
    if (lower.startsWith(p)) return true;
  }
  if (CONSONANT_SOUND_VOWEL_WORDS.includes(lower)) return false;
  if (/^(uni[fvct]|eu[lrp]|one$)/.test(lower)) return false;
  return /^[aeiou]/.test(lower);
}

let aSlots = 0;
let anSlots = 0;
let capSlots = 0;
const articleViolations = [];
const capViolations = [];
const missingKeys = [];

for (const p of [...mockPassages, ...textbookPassages]) {
  for (let si = 0; si < p.sentences.length; si++) {
    const s = p.sentences[si];
    for (const f of (s.focus || [])) {
      const key = `${p.id}:${si}:${f.phrase}`;
      const entry = bank[key];
      if (!entry) {
        missingKeys.push(key);
        continue;
      }
      const cands = [...(entry.syn || []), ...(entry.ant || []), ...(entry.skew || [])];
      const idx = s.en.indexOf(f.phrase);
      if (idx > 0) {
        const prefix = s.en.slice(0, idx);
        const m = prefix.match(/(?:^|[\s([{"'“‘])(a|an)\s+$/i);
        if (m) {
          const article = m[1].toLowerCase();
          if (article === 'a') {
            aSlots++;
            for (const c of cands) {
              if (startsWithVowelSound(c)) {
                articleViolations.push(`${key}: 'a ${c}' (vowel sound after 'a')`);
              }
            }
          } else if (article === 'an') {
            anSlots++;
            for (const c of cands) {
              if (!startsWithVowelSound(c)) {
                articleViolations.push(`${key}: 'an ${c}' (consonant sound after 'an')`);
              }
            }
          }
        }
      }
      if (/^[A-Z]/.test(f.phrase)) {
        capSlots++;
        for (const c of cands) {
          if (!/^[A-Z]/.test(String(c).trim())) {
            capViolations.push(`${key}: '${c}' (expected initial uppercase)`);
          }
        }
      }
    }
  }
}

console.log(SENTINEL + JSON.stringify({
  aSlots,
  anSlots,
  capSlots,
  missingCount: missingKeys.length,
  articleViolationCount: articleViolations.length,
  articleViolationsSample: articleViolations.slice(0, 15),
  capViolationCount: capViolations.length,
  capViolationsSample: capViolations.slice(0, 15),
}));
""",
            include_corpus=True,
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export allVocabTransforms.")
        self.assertEqual(data["missingCount"], 0, f"Missing {data['missingCount']} vocab transform entries.")
        self.assertGreaterEqual(data["aSlots"], 19, f"Expected >= 19 'a ' slots in corpus, detected {data['aSlots']}.")
        self.assertGreaterEqual(data["anSlots"], 4, f"Expected >= 4 'an ' slots in corpus, detected {data['anSlots']}.")
        self.assertGreaterEqual(data["capSlots"], 16, f"Expected >= 16 capitalized slots, detected {data['capSlots']}.")
        self.assertEqual(
            data["articleViolationCount"],
            0,
            f"Phonetic a/an violations detected ({data['articleViolationCount']}): {data['articleViolationsSample']}",
        )
        self.assertEqual(
            data["capViolationCount"],
            0,
            f"Capitalization violations detected ({data['capViolationCount']}): {data['capViolationsSample']}",
        )

    def test_t1_f04_05_global_skew_reuse_at_most_four(self) -> None:
        """T1-F04-05: Every normalized skew word appears <= 4 times globally across allVocabTransforms."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.allVocabTransforms;
if (!bank || typeof bank !== 'object') {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'allVocabTransforms' }));
  process.exit(0);
}
const counts = new Map();
for (const entry of Object.values(bank)) {
  for (const w of (entry?.skew || [])) {
    const norm = String(w).trim().toLowerCase();
    counts.set(norm, (counts.get(norm) || 0) + 1);
  }
}
const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
const violations = entries.filter(([, c]) => c > 4);
console.log(SENTINEL + JSON.stringify({
  uniqueSkewCount: counts.size,
  maxCount: entries.length ? entries[0][1] : 0,
  violationCount: violations.length,
  topOffenders: violations.slice(0, 15),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export allVocabTransforms.")
        self.assertGreater(data["uniqueSkewCount"], 0, "allVocabTransforms must contain skew candidates.")
        self.assertLessEqual(
            data["maxCount"],
            4,
            f"Global skew reuse cap violated (max={data['maxCount']} > 4, {data['violationCount']} words): "
            f"{data['topOffenders']}",
        )


class TestTier1F05TitleClaimBanks(E2ETestCase):
    """F-05: Mass Gen — 제목·주장 Banks (Exact 4:10 Ratio) (T1-F05-01..05)."""

    def test_t1_f05_01_mock_title_bank_exact_210_items(self) -> None:
        """T1-F05-01: titleBankMock has exact 210 items (21 passages × [5 EN + 5 KO])."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.titleBankMock;
if (!Array.isArray(bank)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'titleBankMock' }));
  process.exit(0);
}
const expectedIds = mockPassages.map(p => p.id);
const perPassage = {};
for (const id of expectedIds) perPassage[id] = { en: 0, ko: 0, other: 0 };
const unknownIds = [];
for (const q of bank) {
  if (!(q.passageId in perPassage)) {
    unknownIds.push(q.passageId);
    continue;
  }
  if (q.lang === 'en') perPassage[q.passageId].en++;
  else if (q.lang === 'ko') perPassage[q.passageId].ko++;
  else perPassage[q.passageId].other++;
}
const mismatched = Object.entries(perPassage).filter(([, c]) => c.en !== 5 || c.ko !== 5 || c.other !== 0);
console.log(SENTINEL + JSON.stringify({
  total: bank.length,
  passageCount: expectedIds.length,
  unknownIds: unknownIds.slice(0, 10),
  mismatched,
}));
""",
            include_corpus=True,
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export titleBankMock.")
        self.assertEqual(data["total"], 210, f"titleBankMock must contain exact 210 items, got {data['total']}.")
        self.assertEqual(data["unknownIds"], [], f"Unknown passageIds in titleBankMock: {data['unknownIds']}")
        self.assertEqual(
            data["mismatched"],
            [],
            f"Every one of the 21 mock passages must have exact 5 EN + 5 KO items; mismatched: {data['mismatched']}",
        )

    def test_t1_f05_02_textbook_title_bank_exact_8_items_4_to_10_ratio(self) -> None:
        """T1-F05-02: titleBankTextbook has exact 8 items (2 lessons × [2 EN + 2 KO]) — exact 4:10 ratio vs mock."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const tb = gen.titleBankTextbook;
const mock = gen.titleBankMock;
const all = gen.allTitleQuestions;
if (!Array.isArray(tb) || !Array.isArray(mock) || !Array.isArray(all)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'titleBankTextbook/titleBankMock/allTitleQuestions' }));
  process.exit(0);
}
const perLesson = { 'tb-neungyul-2-l2': { en: 0, ko: 0, other: 0 }, 'tb-neungyul-2-l4': { en: 0, ko: 0, other: 0 } };
const unknownIds = [];
for (const q of tb) {
  if (!(q.passageId in perLesson)) {
    unknownIds.push(q.passageId);
    continue;
  }
  if (q.lang === 'en') perLesson[q.passageId].en++;
  else if (q.lang === 'ko') perLesson[q.passageId].ko++;
  else perLesson[q.passageId].other++;
}
console.log(SENTINEL + JSON.stringify({
  tbTotal: tb.length,
  mockTotal: mock.length,
  allTotal: all.length,
  perLesson,
  unknownIds,
}));
""",
        )
        self.assertNotIn("missingExport", data, f"Missing generated title bank export: {data.get('missingExport')}")
        self.assertEqual(data["tbTotal"], 8, f"titleBankTextbook must have exact 8 items, got {data['tbTotal']}.")
        self.assertEqual(data["mockTotal"], 210, f"titleBankMock must have exact 210 items, got {data['mockTotal']}.")
        self.assertEqual(data["allTotal"], 218, f"allTitleQuestions must have exact 218 items, got {data['allTotal']}.")
        self.assertEqual(data["unknownIds"], [], f"Unexpected textbook passageIds: {data['unknownIds']}")
        for lid in ("tb-neungyul-2-l2", "tb-neungyul-2-l4"):
            counts = data["perLesson"][lid]
            self.assertEqual(
                (counts["en"], counts["ko"], counts["other"]),
                (2, 2, 0),
                f"Lesson {lid} must have exact 2 EN + 2 KO items (4:10 ratio), got {counts}.",
            )
        # Verify exact 4:10 per-unit ratio
        mock_per_unit = data["mockTotal"] / 21
        tb_per_unit = data["tbTotal"] / 2
        self.assertAlmostEqual(
            tb_per_unit / mock_per_unit,
            0.4,
            places=6,
            msg=f"Textbook-to-mock per-unit ratio must be exact 4:10 (0.4), got {tb_per_unit}:{mock_per_unit}.",
        )

    def test_t1_f05_03_every_title_question_five_options_one_correct(self) -> None:
        """T1-F05-03: All 218 items have unique id, valid style/lang, exact 5 unique options, and exact 1 isCorrect."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const all = gen.allTitleQuestions;
if (!Array.isArray(all)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'allTitleQuestions' }));
  process.exit(0);
}
const validStyles = new Set(['title', 'claim', 'gist']);
const validLangs = new Set(['en', 'ko']);
const seenIds = new Set();
const issues = [];
for (const q of all) {
  if (!q.id || seenIds.has(q.id)) issues.push(`duplicate/empty id: ${String(q.id)}`);
  seenIds.add(q.id);
  if (!validStyles.has(q.style)) issues.push(`${q.id}: invalid style=${String(q.style)}`);
  if (!validLangs.has(q.lang)) issues.push(`${q.id}: invalid lang=${String(q.lang)}`);
  const opts = Array.isArray(q.options) ? q.options : [];
  if (opts.length !== 5) issues.push(`${q.id}: options.length=${opts.length} (expected 5)`);
  const correctCount = opts.filter(o => o && o.isCorrect === true).length;
  if (correctCount !== 1) issues.push(`${q.id}: isCorrect count=${correctCount} (expected 1)`);
  const texts = opts.map(o => String(o?.text || '').trim().toLowerCase());
  if (texts.some(t => !t) || new Set(texts).size !== opts.length) {
    issues.push(`${q.id}: empty or duplicate option texts`);
  }
}
console.log(SENTINEL + JSON.stringify({
  total: all.length,
  uniqueIds: seenIds.size,
  issueCount: issues.length,
  issuesSample: issues.slice(0, 15),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export allTitleQuestions.")
        self.assertEqual(data["total"], 218, f"Expected 218 total 제목·주장 questions, got {data['total']}.")
        self.assertEqual(data["uniqueIds"], 218, f"Expected 218 unique question IDs, got {data['uniqueIds']}.")
        self.assertEqual(
            data["issueCount"],
            0,
            f"Schema/option integrity errors in allTitleQuestions ({data['issueCount']}): {data['issuesSample']}",
        )

    def test_t1_f05_04_title_distractors_valid_trap_types_and_korean_reasons(self) -> None:
        """T1-F05-04: All 4 distractors cover all 4 trapTypes with Korean reasons; correct option has Korean reason."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const all = gen.allTitleQuestions;
if (!Array.isArray(all)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'allTitleQuestions' }));
  process.exit(0);
}
const requiredTraps = ['too-narrow', 'too-broad', 'polarity-flip', 'topic-drift'];
const validTraps = new Set(requiredTraps);
const issues = [];
for (const q of all) {
  const opts = Array.isArray(q.options) ? q.options : [];
  const distractors = opts.filter(o => o && o.isCorrect === false);
  const corrects = opts.filter(o => o && o.isCorrect === true);
  if (distractors.length !== 4 || corrects.length !== 1) {
    issues.push(`${q.id}: expected 1 correct + 4 distractors`);
    continue;
  }
  const c = corrects[0];
  if (typeof c.reason !== 'string' || !/[가-힣]/.test(c.reason)) {
    issues.push(`${q.id}: correct option missing Korean reason`);
  }
  const seenTraps = new Set();
  for (const d of distractors) {
    if (!validTraps.has(d.trapType)) {
      issues.push(`${q.id}: invalid distractor trapType=${String(d.trapType)}`);
    } else {
      seenTraps.add(d.trapType);
    }
    if (typeof d.reason !== 'string' || !/[가-힣]/.test(d.reason)) {
      issues.push(`${q.id}: distractor (${String(d.trapType)}) missing Korean reason`);
    }
  }
  if (seenTraps.size !== 4) {
    issues.push(`${q.id}: distractors did not cover all 4 trapTypes (got ${[...seenTraps].join(',')})`);
  }
}
console.log(SENTINEL + JSON.stringify({
  total: all.length,
  issueCount: issues.length,
  issuesSample: issues.slice(0, 15),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export allTitleQuestions.")
        self.assertEqual(data["total"], 218, f"Expected 218 questions, got {data['total']}.")
        self.assertEqual(
            data["issueCount"],
            0,
            f"TrapType/Korean reason violations ({data['issueCount']}): {data['issuesSample']}",
        )

    def test_t1_f05_05_title_sets_per_passage_use_distinct_paraphrased_answers(self) -> None:
        """T1-F05-05: Within each (passageId, lang) group, all correct option texts are distinct paraphrases."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const all = gen.allTitleQuestions;
if (!Array.isArray(all)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'allTitleQuestions' }));
  process.exit(0);
}
const groups = new Map();
for (const q of all) {
  const key = `${q.passageId}::${q.lang}`;
  if (!groups.has(key)) groups.set(key, []);
  const correct = (q.options || []).find(o => o && o.isCorrect === true);
  groups.get(key).push(String(correct?.text || '').trim().toLowerCase());
}
const dupGroups = [];
for (const [key, answers] of groups.entries()) {
  if (new Set(answers).size !== answers.length) {
    dupGroups.push({ key, count: answers.length, unique: new Set(answers).size });
  }
}
console.log(SENTINEL + JSON.stringify({
  groupCount: groups.size,
  dupGroupCount: dupGroups.length,
  dupGroups: dupGroups.slice(0, 15),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export allTitleQuestions.")
        self.assertEqual(
            data["groupCount"],
            46,
            f"Expected 46 (passageId, lang) groups (21×2 mock + 2×2 textbook), got {data['groupCount']}.",
        )
        self.assertEqual(
            data["dupGroupCount"],
            0,
            f"Correct answers within each (passageId, lang) group must be distinct paraphrases; "
            f"duplicates found in {data['dupGroupCount']} groups: {data['dupGroups']}",
        )


class TestTier1F06LevelTestBankAndUI(E2ETestCase):
    """F-06: Mass Gen — Adaptive Level Test Bank & UI (T1-F06-01..05)."""

    def test_t1_f06_01_level_test_bank_exact_100_items_20_per_grade(self) -> None:
        """T1-F06-01: levelTestBank contains exact 100 items with exact 20 per grade (1..5)."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.levelTestBank;
if (!Array.isArray(bank)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'levelTestBank' }));
  process.exit(0);
}
const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
let invalidGrade = 0;
for (const q of bank) {
  if (q && q.grade in counts) counts[q.grade]++;
  else invalidGrade++;
}
console.log(SENTINEL + JSON.stringify({ total: bank.length, counts, invalidGrade }));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export levelTestBank.")
        self.assertEqual(data["total"], 100, f"levelTestBank must contain exact 100 items, got {data['total']}.")
        self.assertEqual(data["invalidGrade"], 0, f"Found {data['invalidGrade']} items with invalid grade.")
        for g in ("1", "2", "3", "4", "5"):
            self.assertEqual(
                data["counts"][g],
                20,
                f"Grade {g} must have exact 20 level-test items, got {data['counts'][g]}. Full: {data['counts']}",
            )

    def test_t1_f06_02_level_test_items_three_distinct_korean_distractors(self) -> None:
        """T1-F06-02: Every levelTestBank item has Korean answer + 3 distinct Korean distractors not matching answer."""
        data = _eval_generated_json(
            self.node_runner(),
            r"""
const bank = gen.levelTestBank;
if (!Array.isArray(bank)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'levelTestBank' }));
  process.exit(0);
}
const issues = [];
for (const q of bank) {
  const ans = String(q?.answer || '').trim();
  const dists = Array.isArray(q?.distractors) ? q.distractors.map(d => String(d || '').trim()) : [];
  if (!ans || !/[가-힣]/.test(ans)) {
    issues.push(`${q?.id}: missing/non-Korean answer=${JSON.stringify(q?.answer)}`);
  }
  if (dists.length !== 3) {
    issues.push(`${q?.id}: distractors.length=${dists.length} (expected 3)`);
    continue;
  }
  for (const d of dists) {
    if (!d || !/[가-힣]/.test(d)) {
      issues.push(`${q?.id}: empty/non-Korean distractor=${JSON.stringify(d)}`);
    }
  }
  const normDists = dists.map(d => d.replace(/\s+/g, ' ').toLowerCase());
  const normAns = ans.replace(/\s+/g, ' ').toLowerCase();
  if (new Set(normDists).size !== 3) {
    issues.push(`${q?.id}: duplicate distractors=${JSON.stringify(dists)}`);
  }
  if (normDists.includes(normAns)) {
    issues.push(`${q?.id}: answer overlaps distractors (${ans})`);
  }
}
console.log(SENTINEL + JSON.stringify({
  total: bank.length,
  issueCount: issues.length,
  issuesSample: issues.slice(0, 15),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export levelTestBank.")
        self.assertEqual(data["total"], 100, f"Expected 100 items, got {data['total']}.")
        self.assertEqual(
            data["issueCount"],
            0,
            f"Level test distractor/answer issues ({data['issueCount']}): {data['issuesSample']}",
        )

    def test_t1_f06_03_level_test_unique_ids_and_phrases(self) -> None:
        """T1-F06-03: All 100 levelTestBank items have unique IDs and unique case-insensitive phrases."""
        data = _eval_generated_json(
            self.node_runner(),
            """
const bank = gen.levelTestBank;
if (!Array.isArray(bank)) {
  console.log(SENTINEL + JSON.stringify({ missingExport: 'levelTestBank' }));
  process.exit(0);
}
const ids = new Set();
const phrases = new Set();
const dupIds = [];
const dupPhrases = [];
for (const q of bank) {
  const id = String(q?.id || '').trim();
  const ph = String(q?.phrase || '').trim().toLowerCase();
  if (!id || ids.has(id)) dupIds.push(id);
  ids.add(id);
  if (!ph || phrases.has(ph)) dupPhrases.push(ph);
  phrases.add(ph);
}
console.log(SENTINEL + JSON.stringify({
  total: bank.length,
  uniqueIds: ids.size,
  uniquePhrases: phrases.size,
  dupIds: dupIds.slice(0, 10),
  dupPhrases: dupPhrases.slice(0, 10),
}));
""",
        )
        self.assertNotIn("missingExport", data, "src/content/generated/index.ts must export levelTestBank.")
        self.assertEqual(data["uniqueIds"], 100, f"Expected 100 unique IDs, got {data['uniqueIds']} (dups: {data['dupIds']}).")
        self.assertEqual(
            data["uniquePhrases"],
            100,
            f"Expected 100 unique phrases, got {data['uniquePhrases']} (dups: {data['dupPhrases']}).",
        )

    def test_t1_f06_04_level_test_ui_renders_ten_questions_and_completes(self) -> None:
        """T1-F06-04: Level Test UI shows '문항 1 / 10' at 3등급 with 4 choices + '모름' and completes with '진단 완료'."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        dialog = open_vocab_modal(page)
        test_tab = dialog.get_by_role("tab", name=re.compile(r"수준\s*테스트")).or_(
            dialog.get_by_role("button", name=re.compile(r"수준\s*테스트"))
        )
        self.assertGreater(test_tab.count(), 0, "VocabManagerModal must have a '수준 테스트' tab.")
        test_tab.first.click()

        dialog_text = dialog.inner_text()
        self.assertRegex(
            dialog_text,
            r"문항\s*1\s*/\s*10",
            f"Level test must start at '문항 1 / 10'. Dialog text: {dialog_text[:300]!r}",
        )
        self.assertIn(
            "3등급",
            dialog_text,
            f"Adaptive level test must start exploration at 3등급. Dialog text: {dialog_text[:300]!r}",
        )

        unknown_btn = dialog.get_by_role("button", name=re.compile(r"모름"))
        self.assertGreater(unknown_btn.count(), 0, "Level test must include a '모름' button.")
        self.assertTrue(unknown_btn.first.is_visible(), "'모름' button must be visible.")

        choice_btns = dialog.locator(".ltest-opts button, .ltest-choices button")
        if choice_btns.count() > 0:
            # 4 meaning choices (plus optionally 모름 if inside same container)
            count = choice_btns.count()
            self.assertIn(
                count,
                (4, 5),
                f"Expected 4 meaning options (+ optional 모름 = 4 or 5 buttons), found {count}.",
            )

        for step in range(1, 11):
            step_txt = dialog.inner_text()
            self.assertRegex(
                step_txt,
                rf"문항\s*{step}\s*/\s*10",
                f"Expected '문항 {step} / 10' during level test progression. Got: {step_txt[:250]!r}",
            )
            # Click first option or 모름 to advance
            unknown_btn = dialog.get_by_role("button", name=re.compile(r"모름"))
            unknown_btn.first.click()
            page.wait_for_timeout(80)

        done_text = dialog.inner_text()
        self.assertIn(
            "진단 완료",
            done_text,
            f"Answering 10 level-test questions must reach '진단 완료'. Got: {done_text[:300]!r}",
        )
        self.assertRegex(
            done_text,
            r"[1-5]등급",
            f"Level test completion must display recommended grade 1~5등급. Got: {done_text[:300]!r}",
        )

    def test_t1_f06_05_applying_level_test_grade_updates_badges_and_persists(self) -> None:
        """T1-F06-05: Clicking '{N}등급 적용하기' updates Home & Passage grade badge and persists across reload."""
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url)

        dialog = open_vocab_modal(page)
        test_tab = dialog.get_by_role("tab", name=re.compile(r"수준\s*테스트")).or_(
            dialog.get_by_role("button", name=re.compile(r"수준\s*테스트"))
        )
        test_tab.first.click()

        # Click '모름' 10 times so adaptive staircase deterministically recommends 5등급 (distinct from default 3등급)
        for _ in range(10):
            dialog.get_by_role("button", name=re.compile(r"모름")).first.click()
            page.wait_for_timeout(60)

        apply_btn = dialog.get_by_role("button", name=re.compile(r"5등급\s*적용"))
        self.assertGreater(
            apply_btn.count(),
            0,
            f"Expected '5등급 적용하기' button after 10 '모름' answers. Dialog text: {dialog.inner_text()[:300]!r}",
        )
        apply_btn.first.click()
        page.wait_for_timeout(150)

        # Close modal if still visible
        if dialog.is_visible():
            close_btn = dialog.get_by_role("button", name=re.compile(r"닫기"))
            if close_btn.count() > 0 and close_btn.first.is_visible():
                close_btn.first.click()
            else:
                page.keyboard.press("Escape")
            dialog.wait_for(state="hidden", timeout=4000)

        # Verify Home shows 5등급
        _nav_button(page, "홈").click()
        page.wait_for_timeout(150)
        home_text = page.locator("main").inner_text()
        self.assertIn("5등급", home_text, f"Home screen must reflect applied '5등급'. Text: {home_text[:400]!r}")

        # Verify Passage shows 5등급 (or modal inside Passage shows 5등급)
        _nav_button(page, "지문").click()
        page.wait_for_timeout(150)
        passage_text = page.locator("main").inner_text()
        if "5등급" not in passage_text:
            dlg2 = open_vocab_modal(page)
            self.assertIn(
                "5등급",
                dlg2.inner_text(),
                "Passage VocabManagerModal must reflect applied '5등급'.",
            )
            page.keyboard.press("Escape")
            dlg2.wait_for(state="hidden", timeout=4000)

        # Reload and confirm persistence
        page.reload(wait_until="domcontentloaded")
        page.locator("#root > *").first.wait_for(state="visible", timeout=15000)
        # Re-enter guest if AuthScreen re-appeared on reload
        if page.get_by_role("navigation", name="주요 메뉴").count() == 0:
            enter_app_as_guest(page, self.base_url)
        else:
            dismiss_tutorial_if_open(page, timeout_ms=800)

        _nav_button(page, "홈").click()
        page.wait_for_timeout(150)
        reloaded_home = page.locator("main").inner_text()
        self.assertIn(
            "5등급",
            reloaded_home,
            f"Applied grade '5등급' must persist across full page reload. Home text: {reloaded_home[:400]!r}",
        )
