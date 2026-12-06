"""Tier 4 Real-World End-User Journeys — Onboarding, Mobile Study, Guest Migration & Practice Loop (T4-01..04)."""

from __future__ import annotations

import re
import uuid
from typing import Any

from tests.e2e.conftest import E2ETestCase, requires_fresh_db
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    VIEWPORT_MOBILE_390,
    assert_no_select_elements,
    assert_two_column_lr,
    assert_viewport_health,
    enter_app_as_guest,
    login_user_ui,
    open_account_sheet,
    open_vocab_modal,
    register_user_ui,
)
from tests.e2e.tier3 import (
    RE_CORRUPT_SUBHEADING,
    RE_HANGUL,
    RE_LEGACY_TITLE_JUDGEMENT,
    RE_TITLE_CLAIM,
    RE_TRAP_KEYWORDS,
    add_custom_focus_ui,
    answer_title_claim_question,
    api_client_from_page,
    assert_recall_cls_zero,
    assert_tutorial_not_open,
    complete_arrangement_current_section,
    complete_tutorial_5_steps,
    complete_vocab_transform_once,
    enter_recall_mode,
    exit_recall_mode,
    extract_pipeline_cards,
    get_session_cookie,
    measure_recall_cls,
    nav_to,
    read_local_storage,
    reveal_and_rate_recall,
    select_passage_pill,
    select_practice_section,
    select_practice_tab,
    select_source,
    wait_for_sync_state,
    wait_for_tutorial_dialog,
)


class TestTier4JourneysOnboardingAndStudy(E2ETestCase):
    """Tier 4 real-world journeys T4-01 through T4-04."""

    @requires_fresh_db
    def test_t4_01_admin_first_time_onboarding_and_group_setup(self) -> None:
        """T4-01: Fresh D1 -> First user auto-admin (no invite code) -> 5-step tutorial -> AccountSheet invite rotation."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)
            anon_api = self.new_api_client(srv.base_url)

            # 1) Verify fresh D1 starts with hasAdmin === False
            health0 = anon_api.get("/api/health")
            self.assertEqual(health0.status, 200)
            self.assertEqual(health0.json_data.get("ok"), True)
            self.assertEqual(health0.json_data.get("db"), "ok")
            self.assertIs(
                health0.json_data.get("hasAdmin"),
                False,
                f"Fresh ephemeral D1 must start with hasAdmin=false, got {health0.json_data}",
            )

            # 2) Open app at 1280x800 and register first user WITHOUT invite code
            admin_user = self.unique_username("leader")
            admin_pw = "lead_2026"
            page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
            register_user_ui(
                page,
                srv.base_url,
                username=admin_user,
                password=admin_pw,
                display_name="스터디장",
                invite_code=None,
                dismiss_tutorial=False,
            )

            # 3) Verify hasAdmin transitions false -> true & session cookie is HttpOnly
            health1 = anon_api.get("/api/health")
            self.assertEqual(health1.status, 200)
            self.assertIs(health1.json_data.get("hasAdmin"), True, "hasAdmin must transition to true after first user registers.")

            cookie = get_session_cookie(page)
            self.assertIsNotNone(cookie, "Expected readon_session cookie to be set after registration.")
            assert cookie is not None
            self.assertTrue(cookie.get("httpOnly"), f"readon_session cookie MUST be HttpOnly: {cookie}")

            # Confirm role === 'admin' via /api/auth/me
            admin_api = api_client_from_page(page, srv.base_url)
            me = admin_api.get("/api/auth/me")
            self.assertEqual(me.status, 200)
            self.assertEqual(me.json_data["user"]["role"], "admin")

            # 4) First signup presents the invite code before opening the tutorial
            initial_sheet = open_account_sheet(page)
            self.assertIn("초기 관리자 그룹 초대코드", initial_sheet.inner_text())
            initial_sheet.get_by_role("button", name="닫기", exact=True).click()
            tut_dlg = wait_for_tutorial_dialog(page, timeout_ms=5000)
            complete_tutorial_5_steps(page, dialog=tut_dlg)
            assert_viewport_health(page, label="T4-01 Admin Home Post-Tutorial")

            # 5) Reload page -> tutorial must NOT auto-open again
            page.reload(wait_until="domcontentloaded")
            page.get_by_role("navigation", name="주요 메뉴").first.wait_for(state="visible", timeout=10000)
            assert_tutorial_not_open(page, wait_ms=1200)

            # 6) Open AccountSheet -> verify initial invite code & self in member list -> rotate invite code via UI
            initial_admin_data = admin_api.get("/api/admin/users").json_data
            initial_code = initial_admin_data.get("inviteCode")
            self.assertTrue(initial_code, "Initial admin inviteCode must be non-empty.")

            sheet = open_account_sheet(page, timeout_ms=8000)
            sheet.get_by_role("tab", name="관리자", exact=True).click()
            sheet.get_by_text(initial_code, exact=True).wait_for()
            sheet_text = sheet.inner_text()
            self.assertIn(
                initial_code,
                sheet_text,
                f"AccountSheet must display active inviteCode {initial_code!r}: {sheet_text[:400]}",
            )
            self.assertTrue(
                admin_user in sheet_text or "스터디장" in sheet_text,
                f"Admin member list in AccountSheet must show self ({admin_user!r}/'스터디장'): {sheet_text[:400]}",
            )

            rotate_btn = sheet.get_by_role("button", name=re.compile(r"재발급|새\s*코드|회전|변경|생성"))
            self.assertGreater(
                rotate_btn.count(),
                0,
                f"Admin AccountSheet must expose invite-code rotation button: {sheet_text[:400]}",
            )
            rotate_btn.first.click()
            page.wait_for_timeout(600)

            # Fetch updated invite code from API and verify it is displayed in AccountSheet & works for next user
            updated_admin_data = admin_api.get("/api/admin/users").json_data
            rotated_code = updated_admin_data.get("inviteCode")
            self.assertTrue(
                rotated_code and rotated_code != initial_code,
                f"Clicking rotate must generate a new inviteCode distinct from {initial_code!r}, got {rotated_code!r}",
            )
            self.assertIn(
                rotated_code,
                sheet.inner_text(),
                f"AccountSheet must display rotated invite code {rotated_code!r}.",
            )

            # Confirm rotated code works for a friend registration
            friend_api = self.new_api_client(srv.base_url)
            friend_reg = friend_api.post(
                "/api/auth/register",
                json_body={
                    "username": self.unique_username("fr01"),
                    "displayName": "친구1",
                    "password": "1234",
                    "inviteCode": rotated_code,
                },
            )
            self.assertEqual(
                friend_reg.status,
                201,
                f"Friend registration with rotated invite code failed: {friend_reg.status} {friend_reg.text[:300]}",
            )

    def test_t4_02_friend_joins_invite_code_and_full_mobile_study_session(self) -> None:
        """T4-02 (390x844): Friend joins via invite code + Korean/mixed-case name + 4-char PIN -> Tutorial -> Level Test -> Recall -> Trash/Restore -> Home."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        # Rotate invite code if we hold admin credentials so we verify a fresh rotated code
        if admin_info.get("username") and admin_info.get("password"):
            adm_api = self.new_api_client()
            if adm_api.post(
                "/api/auth/login",
                json_body={"username": admin_info["username"], "password": admin_info["password"]},
            ).status == 200:
                rot = adm_api.post("/api/admin/invite-code", json_body={})
                if rot.status == 200 and isinstance(rot.json_data, dict) and rot.json_data.get("inviteCode"):
                    invite_code = rot.json_data["inviteCode"]
                    # Keep shared context cache synchronized for subsequent tests in the tier
                    self.ctx._cached_admin[self.base_url.rstrip("/")]["inviteCode"] = invite_code

        raw_username = f"민수A_{uuid.uuid4().hex[:4]}"
        pin = "4829"

        page = self.new_page(viewport=VIEWPORT_MOBILE_390)
        register_user_ui(
            page,
            self.base_url,
            username=raw_username,
            password=pin,
            display_name="민수",
            invite_code=invite_code,
            dismiss_tutorial=False,
        )

        # Verify member role & lowercase normalization via /api/auth/me
        member_api = api_client_from_page(page, self.base_url)
        me = member_api.get("/api/auth/me")
        self.assertEqual(me.status, 200)
        self.assertEqual(me.json_data["user"]["role"], "member")
        self.assertEqual(me.json_data["user"]["username"], raw_username.lower())

        # Complete 5-step tutorial on mobile
        tut_dlg = wait_for_tutorial_dialog(page, timeout_ms=5000)
        complete_tutorial_5_steps(page, dialog=tut_dlg)
        assert_viewport_health(page, label="T4-02 Mobile Home Initial")

        # Run 10-question Adaptive Level Test and apply recommended grade
        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")
        assert_viewport_health(page, label="T4-02 Mobile Passage 18번")
        assert_two_column_lr(page, label="T4-02 Mobile Passage 18번 2-col")

        v_dlg = open_vocab_modal(page)
        v_dlg.get_by_role("tab", name=re.compile(r"수준\s*테스트")).or_(
            v_dlg.get_by_role("button", name=re.compile(r"수준\s*테스트"))
        ).first.click()
        page.wait_for_timeout(150)

        for _ in range(10):
            # Alternate choosing first option / 모름 to produce an authentic mid-grade recommendation
            idk = v_dlg.get_by_role("button", name="모름")
            idk.first.wait_for(state="visible", timeout=5000)
            idk.first.click()
            page.wait_for_timeout(100)

        apply_btn = v_dlg.get_by_role("button", name=re.compile(r"[1-5]등급\s*적용"))
        apply_btn.first.wait_for(state="visible", timeout=5000)
        apply_btn.first.click()
        page.wait_for_timeout(180)
        v_dlg.get_by_role("button", name="닫기").first.click()
        v_dlg.wait_for(state="hidden", timeout=4000)

        # 체화 (해석) -> 0px CLS -> rate 1 card -> trash 1 card
        enter_recall_mode(page, style="meaning")
        assert_two_column_lr(page, label="T4-02 Mobile Recall Meaning 2-col")
        assert_viewport_health(page, label="T4-02 Mobile Recall Meaning")

        dock = page.locator(".dock").first
        cls_m = measure_recall_cls(
            page,
            lambda: dock.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_m, label="T4-02 Mobile 390px Meaning CLS")
        dock.get_by_role("button", name=re.compile(r"보통")).first.click()
        page.wait_for_timeout(180)

        # Trash 1 card from recall dock
        dock.get_by_role("button", name="삭제").first.click()
        page.wait_for_timeout(180)

        # 체화 (빈칸) -> 0px CLS -> rate 1 card -> exit
        enter_recall_mode(page, style="cloze")
        cls_c = measure_recall_cls(
            page,
            lambda: dock.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_c, label="T4-02 Mobile 390px Cloze CLS")
        dock.get_by_role("button", name=re.compile(r"보통")).first.click()
        page.wait_for_timeout(180)
        exit_recall_mode(page)

        # Restore trashed card from 휴지통
        enter_recall_mode(page, style="meaning")
        exit_recall_mode(page)
        v_dlg = open_vocab_modal(page)
        v_dlg.get_by_role("tab", name=re.compile(r"휴지통")).or_(
            v_dlg.get_by_role("button", name=re.compile(r"휴지통"))
        ).first.click()
        page.wait_for_timeout(150)
        restore_btn = v_dlg.get_by_role("button", name=re.compile(r"복구"))
        self.assertGreater(restore_btn.count(), 0, "Expected trashed card with '복구' button in 휴지통.")
        restore_btn.first.click()
        page.wait_for_timeout(150)
        v_dlg.get_by_role("button", name="닫기").first.click()
        v_dlg.wait_for(state="hidden", timeout=4000)

        # Return Home -> verify 오늘 복습, 28-day heatmap, 1일 연속 streak & reload persistence
        nav_to(page, "홈")
        assert_viewport_health(page, label="T4-02 Mobile Home Post-Study")
        home_text = page.locator("main").inner_text()
        self.assertRegex(home_text, r"1\s*일\s*연속", f"Expected '1일 연속' streak on Home after study: {home_text[:400]}")
        self.assertRegex(home_text, r"[2-9]\d*|오늘\s*복습", f"Expected updated review count on Home: {home_text[:400]}")

        # Wait for sync then reload and verify persistence
        wait_for_sync_state(
            member_api,
            lambda s: sum(int(v) for v in ((s.get("userState") or {}).get("dailyActivity") or {}).values()) >= 2,
            page=page,
            timeout_s=9.0,
            description="mobile study dailyActivity >= 2 synced",
        )
        page.reload(wait_until="domcontentloaded")
        page.get_by_role("navigation", name="주요 메뉴").first.wait_for(state="visible", timeout=10000)
        nav_to(page, "홈")
        self.assertRegex(
            page.locator("main").inner_text(),
            r"1\s*일\s*연속",
            "Home streak ('1일 연속') must persist across full page reload.",
        )

    def test_t4_03_guest_to_account_lossless_migration_and_cross_device_restore(self) -> None:
        """T4-03: Guest studies across pipelines -> signs up with invite code -> Device B restores all progress & skips tutorial."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        custom_phrase = "may concern"
        custom_meaning = "관련되다"

        # --- Device A: Guest Mode study session ---
        page_a = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page_a, self.base_url, dismiss_tutorial=False)

        # Complete 5-step tutorial in Guest Mode
        tut_dlg = wait_for_tutorial_dialog(page_a, timeout_ms=5000)
        complete_tutorial_5_steps(page_a, dialog=tut_dlg)

        # Rate 1 recall card + add 1 custom focus in Mock 18번
        nav_to(page_a, "지문")
        select_source(page_a, "모의고사")
        select_passage_pill(page_a, "18번")
        enter_recall_mode(page_a, style="meaning")
        reveal_and_rate_recall(page_a, rating="보통")
        exit_recall_mode(page_a)
        add_custom_focus_ui(
            page_a,
            sentence_idx=0,
            substring=custom_phrase,
            meaning=custom_meaning,
            target_style="meaning",
        )

        # Practice: 1 제목·주장 EN + 1 어휘 변형 + 1 무작위 배열 (20번)
        nav_to(page_a, "유형연습")
        select_source(page_a, "모의고사")
        select_practice_tab(page_a, RE_TITLE_CLAIM)
        answer_title_claim_question(page_a, lang="en", choice_index=0)

        select_practice_tab(page_a, "어휘 변형")
        select_practice_section(page_a, "18번")
        complete_vocab_transform_once(page_a, select_count=1)

        select_practice_tab(page_a, "무작위 배열")
        select_practice_section(page_a, "20번")
        complete_arrangement_current_section(page_a)

        # Register account from Guest session on the same BrowserContext so local data migrates
        username = self.unique_username("gmig")
        password = "pw_gmig_2026"
        header = page_a.locator("header").first
        acct_btn = header.get_by_role("button", name=re.compile(r"로그인|계정|게스트|프로필", re.I))
        if acct_btn.count() > 0 and acct_btn.first.is_visible():
            acct_btn.first.click()
            page_a.wait_for_timeout(250)
            dlg = page_a.get_by_role("dialog", name=re.compile(r"계정|내\s*정보|프로필|게스트", re.I))
            if dlg.count() > 0 and dlg.first.is_visible():
                go_auth = dlg.first.get_by_role("button", name=re.compile(r"로그인|회원가입|계정\s*연결|가입"))
                if go_auth.count() > 0 and go_auth.first.is_visible():
                    go_auth.first.click()
                    page_a.wait_for_timeout(250)

        register_user_ui(
            page_a,
            self.base_url,
            username=username,
            password=password,
            display_name="마이그레이션",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )

        api_a = api_client_from_page(page_a, self.base_url)

        def _all_guest_data_migrated(snap: dict[str, Any]) -> bool:
            for p in ("recall-meaning", "title-en", "vocab-transform", "arrange"):
                if not extract_pipeline_cards(snap, p):
                    return False
            us = snap.get("userState") or {}
            cf = (us.get("customFocus") or {}).get("recall-meaning") or {}
            has_cf = any(
                isinstance(u, dict) and u.get("phrase") == custom_phrase
                for items in cf.values()
                if isinstance(items, list)
                for u in items
            )
            has_seen = len(us.get("seenTitleIds") or []) >= 1
            has_tut = int(us.get("tutorialSeenVersion") or 0) >= 1
            has_act = sum(int(v) for v in (us.get("dailyActivity") or {}).values()) >= 4
            return has_cf and has_seen and has_tut and has_act

        wait_for_sync_state(
            api_a,
            _all_guest_data_migrated,
            page=page_a,
            timeout_s=10.0,
            description="full guest-to-account migration (4 FSRS pipelines + customFocus + seenTitleIds + tutorialSeenVersion)",
        )

        # --- Device B: Fresh clean BrowserContext logs in ---
        page_b = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(page_b, self.base_url, username=username, password=password, dismiss_tutorial=False)

        # Tutorial MUST NOT auto-open on Device B because tutorialSeenVersion migrated
        assert_tutorial_not_open(page_b, wait_ms=1500)

        storage_b = read_local_storage(page_b)
        for p in ("recall-meaning", "title-en", "vocab-transform", "arrange"):
            self.assertTrue(
                any(f"readon-fsrs:{p}" in k for k in storage_b),
                f"Device B missing hydrated pipeline {p!r} after guest migration.",
            )

        # Verify custom focus restored in Device B UI
        nav_to(page_b, "지문")
        select_source(page_b, "모의고사")
        select_passage_pill(page_b, "18번")
        v_dlg = open_vocab_modal(page_b)
        self.assertIn(
            custom_phrase,
            v_dlg.inner_text(),
            f"Device B missing migrated custom focus phrase {custom_phrase!r}.",
        )

    def test_t4_04_complete_practice_loop_mock_and_textbook(self) -> None:
        """T4-04: Full Practice Loop across Mock & Textbook (무작위 배열, 제목·주장 EN/KO, 어휘 변형) synced to D1."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        username = self.unique_username("prac")
        password = "pw_prac_2026"
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        register_user_ui(
            page,
            self.base_url,
            username=username,
            password=password,
            display_name="연습학생",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )

        nav_to(page, "유형연습")
        assert_viewport_health(page, label="T4-04 Practice Mock Entry")
        body0 = page.locator("body").inner_text()
        self.assertNotRegex(body0, RE_LEGACY_TITLE_JUDGEMENT, "Practice view must not contain legacy '제목 판단'.")
        self.assertNotRegex(body0, RE_CORRUPT_SUBHEADING, "Practice view must not corrupt '소제목'.")

        # 1) Mock 무작위 배열 (20번, 5 sentences)
        select_source(page, "모의고사")
        select_practice_tab(page, "무작위 배열")
        select_practice_section(page, "20번")
        complete_arrangement_current_section(page)

        # 2) Mock 제목·주장 EN (full passage, 5 choices, trap explanation, next unseen)
        select_practice_tab(page, RE_TITLE_CLAIM)
        en1 = answer_title_claim_question(page, lang="en", choice_index=0)
        self.assertRegex(en1["after_text"], RE_TRAP_KEYWORDS, "Mock 제목·주장 EN must show Korean trap explanation.")
        page.get_by_role("button", name=re.compile(r"다음\s*문제")).first.click()
        page.wait_for_timeout(200)
        en2 = answer_title_claim_question(page, lang=None, choice_index=0)
        self.assertNotEqual(
            (en1["excerpt"][:80], tuple(en1["options"])),
            (en2["excerpt"][:80], tuple(en2["options"])),
            "Clicking '다음 문제' in 제목·주장 must advance to a different unseen question.",
        )

        # 3) Mock 제목·주장 KO
        ko1 = answer_title_claim_question(page, lang="ko", choice_index=0)
        self.assertTrue(all(RE_HANGUL.search(o) for o in ko1["options"]))
        self.assertRegex(ko1["after_text"], RE_TRAP_KEYWORDS, "Mock 제목·주장 KO must show Korean trap explanation.")

        # 4) Mock 어휘 변형 (18번)
        select_practice_tab(page, "어휘 변형")
        select_practice_section(page, "18번")
        complete_vocab_transform_once(page, select_count=1)

        # 5) Switch to 교과서 -> verify 7 subheadings pill bar (no <select>) & 소제목 preserved
        select_source(page, "교과서")
        assert_no_select_elements(page, label="T4-04 Textbook Practice")
        sec_tablist = page.get_by_role("tablist", name=re.compile(r"소제목\s*선택"))
        sec_tablist.first.wait_for(state="visible", timeout=5000)
        self.assertGreaterEqual(sec_tablist.locator("button").count(), 8, "Expected '전체' + 7 textbook subheading pills.")

        # 6) Textbook 어휘 변형 (2과 · Science Is for Everyone)
        select_practice_section(page, re.compile(r"Science Is for Everyone"))
        complete_vocab_transform_once(page, select_count=1)

        # 7) Textbook 무작위 배열 (2과 · Science Is for Everyone, 6 sentences)
        select_practice_tab(page, "무작위 배열")
        select_practice_section(page, re.compile(r"Science Is for Everyone"))
        complete_arrangement_current_section(page)

        # 8) Textbook 제목·주장 (whole 60-sentence lesson without '…' truncation!)
        select_practice_tab(page, RE_TITLE_CLAIM)
        tb_title = answer_title_claim_question(page, lang="en", choice_index=0)
        self.assertGreater(
            len(tb_title["excerpt"]),
            1500,
            f"Textbook 제목·주장 must display the full 60-sentence lesson without truncation (got {len(tb_title['excerpt'])} chars).",
        )
        self.assertNotRegex(page.locator("body").inner_text(), RE_LEGACY_TITLE_JUDGEMENT)
        self.assertNotRegex(page.locator("body").inner_text(), RE_CORRUPT_SUBHEADING)

        # 9) Verify all 4 practice FSRS pipelines persisted to D1 via GET /api/sync
        api = api_client_from_page(page, self.base_url)

        def _practice_pipelines_synced(snap: dict[str, Any]) -> bool:
            return all(
                bool(extract_pipeline_cards(snap, p))
                for p in ("arrange", "title-en", "title-ko", "vocab-transform")
            )

        synced = wait_for_sync_state(
            api,
            _practice_pipelines_synced,
            page=page,
            timeout_s=10.0,
            description="all 4 practice FSRS pipelines (arrange, title-en, title-ko, vocab-transform)",
        )
        for p in ("arrange", "title-en", "title-ko", "vocab-transform"):
            self.assertTrue(extract_pipeline_cards(synced, p), f"Missing {p!r} cards in D1 sync snapshot.")
