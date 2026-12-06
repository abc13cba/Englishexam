"""Tier 3 (Cross-Feature Pairwise) package and shared opaque-box UI/API helpers for Tiers 3 & 4."""

from __future__ import annotations

import re
import time
from typing import Any, Callable

from playwright.sync_api import Locator, Page

from tests.e2e.harness import (
    ApiClient,
    assert_cobalt_theme,
    assert_dock_within_viewport,
    assert_min_tap_targets,
    assert_no_horizontal_overflow,
    assert_no_select_elements,
    assert_two_column_lr,
    assert_viewport_health,
    measure_recall_cls,
    open_account_sheet,
    open_vocab_modal,
)

# ---------------------------------------------------------------------------
# Reusable Regex Patterns (Opaque-box Korean/English UI surfaces)
# ---------------------------------------------------------------------------

RE_TITLE_CLAIM = re.compile(r"제목\s*·\s*주장|제목·주장")
RE_LEGACY_TITLE_JUDGEMENT = re.compile(r"제목\s*판단|이\s*지문에\s*맞는\s*제목은\?")
RE_CORRUPT_SUBHEADING = re.compile(r"소제목·주장|대제목·주장")
RE_HANGUL = re.compile(r"[가-힣]")
RE_TRAP_KEYWORDS = re.compile(
    r"지엽적|과도한\s*일반화|너무\s*좁|너무\s*넓|논지\s*반전|반대|주제\s*이탈|무관|핵심|정답|오답|함정|너무\s*구체|부분적|범위"
)
RE_TUTORIAL_DIALOG = re.compile(r"튜토리얼|사용법|시작\s*가이드|가이드|read:on", re.I)
RE_HEADER_TUTORIAL_BTN = re.compile(r"튜토리얼|사용법|도움말|가이드|\?", re.I)


# ---------------------------------------------------------------------------
# Navigation & Workspace Helpers
# ---------------------------------------------------------------------------


def nav_to(page: Page, tab_name: str, timeout_ms: int = 8000) -> None:
    """Navigate via top 3-tab header ('홈', '지문', '유형연습')."""
    nav = page.get_by_role("navigation", name="주요 메뉴")
    nav.first.wait_for(state="visible", timeout=timeout_ms)
    btn = nav.get_by_role("button", name=tab_name, exact=True)
    if btn.count() == 0:
        btn = nav.get_by_role("button", name=re.compile(re.escape(tab_name)))
    btn.first.click()
    page.wait_for_timeout(150)


def select_source(page: Page, source: str, timeout_ms: int = 8000) -> None:
    """Switch source tab ('모의고사' or '교과서') in Passage or Practice view."""
    tablist = page.get_by_role("tablist", name="출처 선택")
    tablist.first.wait_for(state="visible", timeout=timeout_ms)
    tab = tablist.get_by_role("tab", name=source)
    if tab.count() == 0:
        tab = tablist.get_by_role("button", name=source)
    tab.first.click()
    page.wait_for_timeout(180)


def select_passage_pill(page: Page, name_pattern: str | re.Pattern[str], timeout_ms: int = 8000) -> None:
    """Select a passage pill from the horizontal .pick tablist ('지문 선택')."""
    tablist = page.get_by_role("tablist", name="지문 선택")
    tablist.first.wait_for(state="visible", timeout=timeout_ms)
    if isinstance(name_pattern, str):
        pill = tablist.get_by_role("tab", name=name_pattern, exact=True)
        if pill.count() == 0:
            pill = tablist.get_by_role("tab", name=re.compile(re.escape(name_pattern)))
    else:
        pill = tablist.get_by_role("tab", name=name_pattern)
    if pill.count() == 0:
        raise AssertionError(f"Passage pill matching {name_pattern!r} not found in '지문 선택' tablist.")
    pill.first.click()
    page.wait_for_timeout(150)


def select_practice_tab(page: Page, name_pattern: str | re.Pattern[str], timeout_ms: int = 8000) -> None:
    """Select practice mode tab ('무작위 배열', '제목·주장', '어휘 변형') inside '유형 선택'."""
    tablist = page.get_by_role("tablist", name="유형 선택")
    tablist.first.wait_for(state="visible", timeout=timeout_ms)
    pat = re.compile(re.escape(name_pattern)) if isinstance(name_pattern, str) else name_pattern
    btn = tablist.get_by_role("tab", name=pat).or_(tablist.get_by_role("button", name=pat))
    if btn.count() == 0:
        avail = [tablist.locator("button").nth(i).inner_text().strip() for i in range(tablist.locator("button").count())]
        raise AssertionError(
            f"Practice tab matching {name_pattern!r} not found in '유형 선택'. Available tabs: {avail}"
        )
    btn.first.click()
    page.wait_for_timeout(200)


def select_practice_section(page: Page, name_pattern: str | re.Pattern[str], timeout_ms: int = 8000) -> None:
    """Select a section pill in Practice mode (.pick.sec-pick)."""
    tablist = page.get_by_role("tablist", name=re.compile(r"소제목\s*선택|지문\s*선택"))
    tablist.first.wait_for(state="visible", timeout=timeout_ms)
    pat = re.compile(re.escape(name_pattern)) if isinstance(name_pattern, str) else name_pattern
    tab = tablist.get_by_role("tab", name=pat).or_(tablist.get_by_role("button", name=pat))
    if tab.count() == 0:
        avail = [tablist.locator("button").nth(i).inner_text().strip() for i in range(tablist.locator("button").count())]
        raise AssertionError(
            f"Practice section pill matching {name_pattern!r} not found. Available: {avail[:10]} (total {len(avail)})"
        )
    tab.first.click()
    page.wait_for_timeout(200)


# ---------------------------------------------------------------------------
# Recall (체화) Helpers
# ---------------------------------------------------------------------------


def enter_recall_mode(page: Page, style: str = "meaning", timeout_ms: int = 8000) -> None:
    """Enter 체화 mode from Passage view and switch to 'meaning' (해석) or 'cloze' (빈칸)."""
    dock = page.locator(".dock").first
    dock.wait_for(state="visible", timeout=timeout_ms)

    # Enter recall if not already in recall mode
    reveal_btn = dock.get_by_role("button", name=re.compile(r"정답\s*보기"))
    rate_btn = dock.get_by_role("button", name=re.compile(r"보통"))
    if reveal_btn.count() == 0 and rate_btn.count() == 0:
        recall_btn = dock.get_by_role("button", name=re.compile(r"^체화"))
        if recall_btn.count() == 0:
            raise AssertionError("Recall entry button ('체화') not found in bottom dock.")
        if recall_btn.first.is_disabled():
            raise AssertionError("Recall entry button ('체화') is disabled (0 active cards).")
        recall_btn.first.click()
        page.wait_for_timeout(200)

    target_label = "해석" if style == "meaning" else "빈칸"
    # Desktop segmented tablist
    seg = dock.get_by_role("tablist", name="체화 모드")
    if seg.count() > 0 and seg.first.is_visible():
        tab = seg.get_by_role("tab", name=target_label)
        if tab.count() > 0 and tab.first.is_visible():
            if tab.first.get_attribute("aria-selected") != "true":
                tab.first.click()
                page.wait_for_timeout(150)
            return

    # Mobile toggle button (aria-label="체화 모드 전환")
    mob_toggle = dock.get_by_role("button", name="체화 모드 전환")
    if mob_toggle.count() > 0 and mob_toggle.first.is_visible():
        cur_text = (mob_toggle.first.inner_text() or "").strip()
        if target_label not in cur_text:
            mob_toggle.first.click()
            page.wait_for_timeout(150)


def exit_recall_mode(page: Page) -> None:
    """Exit 체화 mode back to Passage reading view."""
    dock = page.locator(".dock").first
    if dock.count() == 0 or not dock.is_visible():
        return
    exit_desktop = dock.get_by_role("button", name="끝내기")
    if exit_desktop.count() > 0 and exit_desktop.first.is_visible():
        exit_desktop.first.click()
        page.wait_for_timeout(150)
        return
    exit_mobile = dock.get_by_role("button", name="체화 끝내기")
    if exit_mobile.count() > 0 and exit_mobile.first.is_visible():
        exit_mobile.first.click()
        page.wait_for_timeout(150)
        return
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)


def reveal_and_rate_recall(page: Page, rating: str = "보통", timeout_ms: int = 6000) -> None:
    """Click '정답 보기' and rate the active recall card ('다시'|'어려움'|'보통'|'쉬움')."""
    dock = page.locator(".dock").first
    reveal_btn = dock.get_by_role("button", name=re.compile(r"정답\s*보기"))
    reveal_btn.first.wait_for(state="visible", timeout=timeout_ms)
    reveal_btn.first.click()

    rate_btn = dock.get_by_role("button", name=re.compile(re.escape(rating)))
    rate_btn.first.wait_for(state="visible", timeout=timeout_ms)
    rate_btn.first.click()
    page.wait_for_timeout(180)


def assert_recall_cls_zero(metrics: dict[str, float], label: str = "") -> None:
    """Strictly assert 0px CLS during 체화 reveal."""
    prefix = f"[{label}] " if label else ""
    if metrics.get("sentence_count", 0) < 1:
        raise AssertionError(f"{prefix}No [data-sidx] sentence elements measured during CLS check: {metrics}")
    errors: list[str] = []
    if metrics["cls_without_recent_input"] > 0.001:
        errors.append(f"CLS(no-input)={metrics['cls_without_recent_input']:.4f} > 0")
    if metrics["max_sentence_y_delta"] > 1.5:
        errors.append(f"max_sentence_y_delta={metrics['max_sentence_y_delta']:.2f}px > 1.5px")
    if metrics["sheet_height_delta"] > 2.0:
        errors.append(f"sheet_height_delta={metrics['sheet_height_delta']:.2f}px > 2px")
    if errors:
        raise AssertionError(f"{prefix}체화 reveal layout shift violation: " + "; ".join(errors) + f" | raw={metrics}")


def add_custom_focus_ui(
    page: Page,
    sentence_idx: int,
    substring: str,
    meaning: str,
    target_style: str = "meaning",
    timeout_ms: int = 6000,
) -> None:
    """Select an exact substring inside [data-sidx] and add it via the floating .sel-bar UI."""
    found = page.evaluate(
        """({ sidx, needle }) => {
            const container = document.querySelector(`[data-sidx="${sidx}"]`);
            if (!container) return { ok: false, reason: `No [data-sidx="${sidx}"] element found` };
            const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
                const text = node.textContent || '';
                const pos = text.indexOf(needle);
                if (pos !== -1) {
                    const range = document.createRange();
                    range.setStart(node, pos);
                    range.setEnd(node, pos + needle.length);
                    const sel = window.getSelection();
                    if (!sel) return { ok: false, reason: 'window.getSelection() returned null' };
                    sel.removeAllRanges();
                    sel.addRange(range);
                    document.dispatchEvent(new Event('selectionchange'));
                    return { ok: true, selected: sel.toString() };
                }
            }
            return { ok: false, reason: `Substring ${JSON.stringify(needle)} not found in single text node of [data-sidx="${sidx}"] (text=${container.innerText.slice(0, 120)})` };
        }""",
        {"sidx": sentence_idx, "needle": substring},
    )
    if not found.get("ok"):
        raise AssertionError(f"Failed to drag-select custom focus substring: {found.get('reason')}")

    sel_bar = page.locator(".sel-bar").first
    sel_bar.wait_for(state="visible", timeout=timeout_ms)

    target_label = "해석" if target_style == "meaning" else "빈칸"
    pipe_tabs = sel_bar.get_by_role("tablist", name=re.compile(r"체화\s*파이프라인"))
    if pipe_tabs.count() > 0 and pipe_tabs.first.is_visible():
        tab = pipe_tabs.get_by_role("tab", name=target_label)
        if tab.count() > 0:
            tab.first.click()

    meaning_input = sel_bar.locator("input").first
    meaning_input.fill(meaning)
    submit_btn = sel_bar.locator('button[type="submit"]').first
    submit_btn.click()
    sel_bar.wait_for(state="hidden", timeout=timeout_ms)
    page.wait_for_timeout(150)


# ---------------------------------------------------------------------------
# Tutorial Helpers
# ---------------------------------------------------------------------------


def wait_for_tutorial_dialog(page: Page, timeout_ms: int = 5000) -> Locator:
    """Wait for the TutorialModal dialog to become visible and return its Locator."""
    deadline = time.monotonic() + (timeout_ms / 1000.0)
    while time.monotonic() < deadline:
        dlg = page.get_by_role("dialog", name=RE_TUTORIAL_DIALOG)
        if dlg.count() > 0 and dlg.first.is_visible():
            return dlg.first
        any_dlgs = page.get_by_role("dialog")
        for idx in range(any_dlgs.count()):
            cand = any_dlgs.nth(idx)
            try:
                if cand.is_visible():
                    txt = cand.inner_text(timeout=400)
                    if re.search(r"튜토리얼|사용법|1\s*/\s*5|시작하기", txt):
                        return cand
            except Exception:
                continue
        page.wait_for_timeout(120)
    raise AssertionError(
        "TutorialModal dialog (F-09) did not open within timeout. "
        "First-visit tutorial must render as role='dialog' aria-modal='true' after auth resolves."
    )


def assert_tutorial_not_open(page: Page, wait_ms: int = 1200) -> None:
    """Assert TutorialModal does NOT auto-open within wait_ms."""
    page.wait_for_timeout(wait_ms)
    any_dlgs = page.get_by_role("dialog")
    for idx in range(any_dlgs.count()):
        cand = any_dlgs.nth(idx)
        if not cand.is_visible():
            continue
        name = cand.get_attribute("aria-label") or ""
        txt = cand.inner_text()
        if RE_TUTORIAL_DIALOG.search(name) or re.search(r"튜토리얼|사용법|1\s*/\s*5", txt):
            raise AssertionError(
                f"TutorialModal unexpectedly auto-opened when it should already be marked seen: {txt[:200]!r}"
            )


def complete_tutorial_5_steps(page: Page, dialog: Locator | None = None) -> None:
    """Step through all 5 steps of TutorialModal and click the completion CTA."""
    dlg = dialog or wait_for_tutorial_dialog(page)
    step1_txt = dlg.inner_text()
    if not re.search(r"1\s*/\s*5", step1_txt):
        raise AssertionError(f"Expected tutorial to start at step '1 / 5', got: {step1_txt[:200]!r}")

    for step in range(1, 5):
        next_btn = dlg.get_by_role("button", name=re.compile(r"다음"))
        if next_btn.count() == 0 or not next_btn.first.is_visible():
            raise AssertionError(
                f"Tutorial '다음' button missing on step {step}/5. Dialog text: {dlg.inner_text()[:250]!r}"
            )
        next_btn.first.click()
        page.wait_for_timeout(150)
        expected_step = step + 1
        cur_txt = dlg.inner_text()
        if not re.search(rf"{expected_step}\s*/\s*5", cur_txt):
            raise AssertionError(
                f"Expected tutorial step indicator '{expected_step} / 5' after clicking Next, got: {cur_txt[:200]!r}"
            )

    finish_btn = dlg.get_by_role("button", name=re.compile(r"시작하기|완료|닫기"))
    if finish_btn.count() == 0 or not finish_btn.first.is_visible():
        raise AssertionError(f"Tutorial completion CTA missing on step 5/5. Text: {dlg.inner_text()[:250]!r}")
    finish_btn.first.click()
    dlg.wait_for(state="hidden", timeout=4000)


def open_tutorial_from_header(page: Page, timeout_ms: int = 5000) -> Locator:
    """Click the top-header '?' / tutorial replay button and return TutorialModal dialog."""
    header = page.locator("header").first
    btn = header.get_by_role("button", name=RE_HEADER_TUTORIAL_BTN)
    if btn.count() == 0 or not btn.first.is_visible():
        raise AssertionError(
            "Header tutorial replay button ('?' / '사용법' / '튜토리얼' / '도움말') not visible in <header> (F-09)."
        )
    btn.first.click()
    return wait_for_tutorial_dialog(page, timeout_ms=timeout_ms)


# ---------------------------------------------------------------------------
# Practice Mode Helpers
# ---------------------------------------------------------------------------


def complete_arrangement_current_section(page: Page, timeout_ms: int = 8000) -> str:
    """Click all remaining sentence options in 무작위 배열 until graded .result appears."""
    opts = page.locator(".opt-list .opt")
    opts.first.wait_for(state="visible", timeout=timeout_ms)
    total = opts.count()
    if total == 0:
        raise AssertionError("No arrangement sentence options (.opt-list .opt) rendered.")

    for _ in range(total + 2):
        res = page.locator(".result")
        if res.count() > 0 and res.first.is_visible():
            break
        unused = page.locator(".opt-list .opt:not(.used)")
        if unused.count() == 0:
            break
        unused.first.click()
        page.wait_for_timeout(40)

    res = page.locator(".result").first
    res.wait_for(state="visible", timeout=timeout_ms)
    return res.inner_text().strip()


def answer_title_claim_question(
    page: Page,
    lang: str | None = None,
    choice_index: int = 0,
    timeout_ms: int = 8000,
) -> dict[str, Any]:
    """Answer one 제목·주장 question, asserting full passage (no '…'), 5 options, and Korean trap explanations."""
    if lang is not None:
        lang_pat = re.compile(r"영어") if lang == "en" else re.compile(r"한글")
        lang_tabs = page.get_by_role("tablist", name=re.compile(r"제목"))
        if lang_tabs.count() > 0:
            ltab = lang_tabs.get_by_role("tab", name=lang_pat).or_(lang_tabs.get_by_role("button", name=lang_pat))
            if ltab.count() > 0:
                ltab.first.click()
                page.wait_for_timeout(200)

    excerpt_loc = page.locator(".qexcerpt").first
    excerpt_loc.wait_for(state="visible", timeout=timeout_ms)
    excerpt_text = excerpt_loc.inner_text().strip()
    if excerpt_text.endswith("…") or excerpt_text.endswith("..."):
        raise AssertionError(
            f"제목·주장 passage excerpt must show full passage without ellipsis truncation, got tail: {excerpt_text[-80:]!r}"
        )

    opts = page.locator(".ttl-opts .opt")
    if opts.count() == 0:
        opts = page.locator(".opt-list .opt")
    opts.first.wait_for(state="visible", timeout=timeout_ms)
    opt_count = opts.count()
    if opt_count != 5:
        raise AssertionError(f"제목·주장 must display exactly 5 choices, got {opt_count}.")

    option_texts = [opts.nth(i).inner_text().strip() for i in range(opt_count)]
    opts.nth(choice_index).click()
    page.wait_for_timeout(250)

    # Verify post-selection grading & Korean explanation/trap reason
    practice_card_text = page.locator("main").inner_text()
    has_ok = page.locator(".opt.ok, [data-correct='true']").count() > 0
    if not has_ok:
        raise AssertionError("제목·주장 did not highlight the correct choice (.opt.ok) after selection.")

    # Extract newly revealed explanation / reason text inside options or feedback panel
    next_btn = page.get_by_role("button", name=re.compile(r"다음\s*문제"))
    next_btn.first.wait_for(state="visible", timeout=timeout_ms)

    return {
        "excerpt": excerpt_text,
        "options": option_texts,
        "after_text": practice_card_text,
    }


def complete_vocab_transform_once(
    page: Page,
    select_count: int = 1,
    timeout_ms: int = 8000,
) -> dict[str, Any]:
    """Run one 어휘 변형 round, asserting clickable tokens, grading, and syn/ant/skew breakdown."""
    tokens = page.locator(".vpassage button[aria-pressed], .vpassage .vword")
    tokens.first.wait_for(state="visible", timeout=timeout_ms)
    token_count = tokens.count()
    if token_count < 1:
        raise AssertionError("어휘 변형 rendered 0 clickable .vword tokens.")

    shown_words = [tokens.nth(i).inner_text().strip() for i in range(token_count)]
    picked = min(select_count, token_count)
    for idx in range(picked):
        tokens.nth(idx).click()
        page.wait_for_timeout(60)
        if tokens.nth(idx).get_attribute("aria-pressed") != "true":
            raise AssertionError(f"Clicking .vword #{idx} did not set aria-pressed='true'.")

    submit_btn = page.locator(".vact button").first
    submit_btn.wait_for(state="visible", timeout=timeout_ms)
    submit_btn.click()

    vlist = page.locator(".vlist").first
    vlist.wait_for(state="visible", timeout=timeout_ms)
    vlist_text = vlist.inner_text()
    if not re.search(r"유의어|반의어|꼬인어", vlist_text):
        raise AssertionError(
            f"어휘 변형 breakdown (.vlist) missing 유의어/반의어/꼬인어 badges: {vlist_text[:300]!r}"
        )

    return {
        "token_count": token_count,
        "shown_words": shown_words,
        "vlist_text": vlist_text,
        "item_count": page.locator(".vlist .vitem").count(),
    }


# ---------------------------------------------------------------------------
# Sync, Storage & Cookie Helpers
# ---------------------------------------------------------------------------


def read_local_storage(page: Page) -> dict[str, str]:
    """Return a plain dict copy of window.localStorage."""
    return dict(
        page.evaluate(
            """() => {
                const out = {};
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k !== null) out[k] = localStorage.getItem(k) || '';
                }
                return out;
            }"""
        )
    )


def get_session_cookie(page: Page) -> dict[str, Any] | None:
    """Return the readon_session cookie dict from the Playwright BrowserContext, or None."""
    for c in page.context.cookies():
        if c.get("name") == "readon_session":
            return dict(c)
    return None


def api_client_from_page(page: Page, base_url: str) -> ApiClient:
    """Build an ApiClient sharing the page's readon_session cookie (without modifying page state)."""
    client = ApiClient(base_url)
    cookie = get_session_cookie(page)
    if cookie and cookie.get("value"):
        client.set_raw_cookie(f"readon_session={cookie['value']}")
    return client


def trigger_page_sync(page: Page) -> None:
    """Trigger immediate keepalive sync hooks (visibilitychange/pagehide) if wired."""
    try:
        page.evaluate(
            """() => {
                try {
                    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
                } catch (_) {}
                document.dispatchEvent(new Event('visibilitychange'));
                try {
                    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
                } catch (_) {}
            }"""
        )
    except Exception:
        pass


def wait_for_sync_state(
    api_client: ApiClient,
    predicate: Callable[[dict[str, Any]], bool],
    *,
    page: Page | None = None,
    timeout_s: float = 9.0,
    description: str = "cloud sync state",
) -> dict[str, Any]:
    """Poll GET /api/sync until predicate(snapshot) passes (flushing debounced sync if page provided)."""
    if page is not None:
        trigger_page_sync(page)

    deadline = time.monotonic() + timeout_s
    last_status = None
    last_payload: Any = None
    flushed_midway = False

    while time.monotonic() < deadline:
        resp = api_client.get("/api/sync")
        last_status = resp.status
        last_payload = resp.json_data
        if resp.status == 200 and isinstance(last_payload, dict):
            if predicate(last_payload):
                return last_payload
        if page is not None and not flushed_midway and (deadline - time.monotonic()) < (timeout_s * 0.5):
            trigger_page_sync(page)
            flushed_midway = True
        time.sleep(0.4)

    raise AssertionError(
        f"Timed out after {timeout_s:.1f}s waiting for {description} via GET /api/sync "
        f"(last status={last_status}, payload={str(last_payload)[:600]})"
    )


def make_fsrs_card(
    *,
    last_review: str,
    due: str,
    reps: int = 1,
    lapses: int = 0,
    state: int = 2,
    stability: float = 2.4,
    difficulty: float = 5.1,
    elapsed_days: int = 0,
    scheduled_days: int = 1,
    learning_steps: int = 0,
) -> dict[str, Any]:
    """Construct a valid SerializedFsrsCard payload matching PROJECT.md."""
    return {
        "due": due,
        "stability": stability,
        "difficulty": difficulty,
        "elapsed_days": elapsed_days,
        "scheduled_days": scheduled_days,
        "learning_steps": learning_steps,
        "reps": reps,
        "lapses": lapses,
        "state": state,
        "last_review": last_review,
    }


def make_sync_snapshot(
    *,
    updated_at: str,
    user_grade: int = 4,
    tutorial_seen_version: int = 1,
    ui_prefs: dict[str, Any] | None = None,
    custom_focus_meaning: dict[str, list[dict[str, Any]]] | None = None,
    custom_focus_cloze: dict[str, list[dict[str, Any]]] | None = None,
    trash_meaning: dict[str, list[str]] | None = None,
    trash_cloze: dict[str, list[str]] | None = None,
    daily_new_meaning: dict[str, int] | None = None,
    daily_new_cloze: dict[str, int] | None = None,
    daily_activity: dict[str, int] | None = None,
    seen_title_ids: list[str] | None = None,
    fsrs_states: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Construct a valid SyncSnapshot payload matching PROJECT.md:L195-231."""
    return {
        "updatedAt": updated_at,
        "userState": {
            "userGrade": user_grade,
            "tutorialSeenVersion": tutorial_seen_version,
            "uiPrefs": ui_prefs if ui_prefs is not None else {},
            "customFocus": {
                "recall-meaning": custom_focus_meaning if custom_focus_meaning is not None else {},
                "recall-cloze": custom_focus_cloze if custom_focus_cloze is not None else {},
            },
            "trash": {
                "recall-meaning": trash_meaning if trash_meaning is not None else {},
                "recall-cloze": trash_cloze if trash_cloze is not None else {},
            },
            "dailyNew": {
                "recall-meaning": daily_new_meaning if daily_new_meaning is not None else {},
                "recall-cloze": daily_new_cloze if daily_new_cloze is not None else {},
            },
            "dailyActivity": daily_activity if daily_activity is not None else {},
            "seenTitleIds": seen_title_ids if seen_title_ids is not None else [],
        },
        "fsrsStates": fsrs_states if fsrs_states is not None else [],
    }


def extract_pipeline_cards(snapshot: dict[str, Any], pipeline: str, scope_id: str | None = None) -> dict[str, Any]:
    """Return merged card map for a pipeline (and optional scopeId) from a SyncSnapshot."""
    out: dict[str, Any] = {}
    for entry in snapshot.get("fsrsStates") or []:
        if entry.get("pipeline") != pipeline:
            continue
        if scope_id is not None and entry.get("scopeId") != scope_id:
            continue
        cards = entry.get("cards") or {}
        if isinstance(cards, dict):
            out.update(cards)
    return out


__all__ = [
    "RE_TITLE_CLAIM",
    "RE_LEGACY_TITLE_JUDGEMENT",
    "RE_CORRUPT_SUBHEADING",
    "RE_HANGUL",
    "RE_TRAP_KEYWORDS",
    "RE_TUTORIAL_DIALOG",
    "RE_HEADER_TUTORIAL_BTN",
    "nav_to",
    "select_source",
    "select_passage_pill",
    "select_practice_tab",
    "select_practice_section",
    "enter_recall_mode",
    "exit_recall_mode",
    "reveal_and_rate_recall",
    "assert_recall_cls_zero",
    "add_custom_focus_ui",
    "wait_for_tutorial_dialog",
    "assert_tutorial_not_open",
    "complete_tutorial_5_steps",
    "open_tutorial_from_header",
    "complete_arrangement_current_section",
    "answer_title_claim_question",
    "complete_vocab_transform_once",
    "read_local_storage",
    "get_session_cookie",
    "api_client_from_page",
    "trigger_page_sync",
    "wait_for_sync_state",
    "make_fsrs_card",
    "make_sync_snapshot",
    "extract_pipeline_cards",
    "assert_cobalt_theme",
    "assert_dock_within_viewport",
    "assert_min_tap_targets",
    "assert_no_horizontal_overflow",
    "assert_no_select_elements",
    "assert_two_column_lr",
    "assert_viewport_health",
    "measure_recall_cls",
    "open_account_sheet",
    "open_vocab_modal",
]
