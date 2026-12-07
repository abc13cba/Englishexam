"""Tier 4 Real-World End-User Journeys — Concurrent Sync, Admin Moderation, Grade Inflow & 360px Full Sweep (T4-05..08)."""

from __future__ import annotations

import json
import re
import time
from typing import Any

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
    login_user_ui,
    measure_recall_cls,
    open_account_sheet,
    open_vocab_modal,
    register_user_ui,
)
from tests.e2e.tier3 import (
    RE_CORRUPT_SUBHEADING,
    RE_LEGACY_TITLE_JUDGEMENT,
    RE_TITLE_CLAIM,
    add_custom_focus_ui,
    answer_title_claim_question,
    api_client_from_page,
    assert_recall_cls_zero,
    complete_tutorial,
    complete_vocab_transform_once,
    enter_recall_mode,
    exit_recall_mode,
    extract_pipeline_cards,
    nav_to,
    open_tutorial_from_header,
    read_local_storage,
    reveal_and_rate_recall,
    select_passage_pill,
    select_practice_section,
    select_practice_tab,
    select_source,
    wait_for_sync_state,
    wait_for_tutorial_dialog,
)


class TestTier4JourneysSyncAdminMobile(E2ETestCase):
    """Tier 4 real-world journeys T4-05 through T4-08."""

    def test_t4_05_two_device_concurrent_offline_first_study_and_merge(self) -> None:
        """T4-05: Same user on Device A & Device B studies concurrently -> deterministic FSRS/array/Math.max merge on both."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        username = self.unique_username("twodev")
        password = "pw_twodev_2026"
        custom_phrase = "may concern"
        custom_meaning = "관련되다"

        # Register account on Device A (Context A)
        page_a = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        register_user_ui(
            page_a,
            self.base_url,
            username=username,
            password=password,
            display_name="멀티디바이스",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )

        # Concurrently log into the exact same account on Device B (isolated Context B)
        page_b = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(page_b, self.base_url, username=username, password=password, dismiss_tutorial=True)
        page_b.context.set_offline(True)

        api_user = api_client_from_page(page_a, self.base_url)

        # --- Device A studies Mock 18번 (Card X at t1) + Title A (EN) ---
        nav_to(page_a, "지문")
        select_source(page_a, "모의고사")
        select_passage_pill(page_a, "18번")
        enter_recall_mode(page_a, style="meaning")
        reveal_and_rate_recall(page_a, rating="어려움")
        exit_recall_mode(page_a)

        nav_to(page_a, "유형연습")
        select_source(page_a, "모의고사")
        select_practice_tab(page_a, RE_TITLE_CLAIM)
        answer_title_claim_question(page_a, lang="en", choice_index=0)

        snap_after_a = wait_for_sync_state(
            api_user,
            lambda s: bool(extract_pipeline_cards(s, "recall-meaning", "mock-2026-09-18"))
            and len((s.get("userState") or {}).get("seenTitleIds") or []) >= 1,
            page=page_a,
            timeout_s=9.0,
            description="Device A initial study synced (Mock 18번 + Title A)",
        )
        cards_18_a = extract_pipeline_cards(snap_after_a, "recall-meaning", "mock-2026-09-18")
        card_x_id = next(iter(cards_18_a.keys()))
        card_x_t1 = str(cards_18_a[card_x_id].get("last_review") or "")
        seen_after_a = set((snap_after_a.get("userState") or {}).get("seenTitleIds") or [])
        self.assertTrue(card_x_t1, f"Expected Card X last_review timestamp after Device A sync: {cards_18_a}")

        # Ensure strict monotonic timestamp separation t2 > t1
        time.sleep(1.1)

        # --- Device B studies Mock 20번 + rates Mock 18번 Card X at t2 > t1 + custom focus + Title B (KO) ---
        nav_to(page_b, "지문")
        select_source(page_b, "모의고사")
        select_passage_pill(page_b, "20번")
        enter_recall_mode(page_b, style="meaning")
        reveal_and_rate_recall(page_b, rating="보통")
        exit_recall_mode(page_b)

        select_passage_pill(page_b, "18번")
        enter_recall_mode(page_b, style="meaning")
        reveal_and_rate_recall(page_b, rating="쉬움")
        exit_recall_mode(page_b)

        add_custom_focus_ui(
            page_b,
            sentence_idx=0,
            substring=custom_phrase,
            meaning=custom_meaning,
            target_style="meaning",
        )

        nav_to(page_b, "유형연습")
        select_source(page_b, "모의고사")
        select_practice_tab(page_b, RE_TITLE_CLAIM)
        answer_title_claim_question(page_b, lang="ko", choice_index=0)
        page_b.context.set_offline(False)

        def _merged_both_devices(snap: dict[str, Any]) -> bool:
            c18 = extract_pipeline_cards(snap, "recall-meaning", "mock-2026-09-18")
            c20 = extract_pipeline_cards(snap, "recall-meaning", "mock-2026-09-20")
            if card_x_id not in c18 or not c20:
                return False
            lr = str(c18[card_x_id].get("last_review") or "")
            if lr <= card_x_t1:
                return False
            us = snap.get("userState") or {}
            seen = set(us.get("seenTitleIds") or [])
            if not seen_after_a.issubset(seen) or len(seen) < len(seen_after_a) + 1:
                return False
            cf = (us.get("customFocus") or {}).get("recall-meaning", {}).get("mock-2026-09-18") or []
            return any(isinstance(u, dict) and u.get("phrase") == custom_phrase for u in cf)

        final_snap = wait_for_sync_state(
            api_user,
            _merged_both_devices,
            page=page_b,
            timeout_s=10.0,
            description="deterministic merge of Device A + Device B study progress",
        )
        final_activity = sum(int(v) for v in ((final_snap.get("userState") or {}).get("dailyActivity") or {}).values())
        self.assertGreaterEqual(final_activity, 3, f"dailyActivity should reflect Math.max (>=3), got {final_snap['userState'].get('dailyActivity')}")

        # Reload BOTH contexts and verify both hydrate the merged state (Mock 18번, Mock 20번, custom focus)
        for label, pg in (("Device A", page_a), ("Device B", page_b)):
            pg.reload(wait_until="domcontentloaded")
            pg.get_by_role("navigation", name="주요 메뉴").first.wait_for(state="visible", timeout=10000)
            pg.wait_for_timeout(1000)
            storage = read_local_storage(pg)
            self.assertTrue(
                any("recall-meaning" in k and "mock-2026-09-18" in k for k in storage),
                f"{label} missing Mock 18번 recall-meaning after reload.",
            )
            self.assertTrue(
                any("recall-meaning" in k and "mock-2026-09-20" in k for k in storage),
                f"{label} missing Mock 20번 recall-meaning after reload.",
            )
            nav_to(pg, "지문")
            select_source(pg, "모의고사")
            select_passage_pill(pg, "18번")
            vdlg = open_vocab_modal(pg)
            self.assertIn(
                custom_phrase,
                vdlg.inner_text(),
                f"{label} did not hydrate merged custom focus {custom_phrase!r} after reload.",
            )
            vdlg.get_by_role("button", name="닫기").first.click()
            vdlg.wait_for(state="hidden", timeout=4000)

    def test_t4_06_admin_moderation_and_friend_recovery_lifecycle(self) -> None:
        """T4-06: Admin resets friend password -> session revoked -> friend recovers -> disable lockout -> re-enable."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)
        self.assertTrue(
            admin_info.get("username") and admin_info.get("password"),
            "T4-06 requires admin credentials to verify AccountSheet admin moderation lifecycle.",
        )

        friend_user = self.unique_username("fr06")
        friend_pw_1 = "orig_1234"
        friend_pw_2 = "recov_5678"

        # 1) Friend joins, studies 1 recall card, and syncs to D1
        page_friend = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        register_user_ui(
            page_friend,
            self.base_url,
            username=friend_user,
            password=friend_pw_1,
            display_name="복구친구",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )
        friend_old_api = api_client_from_page(page_friend, self.base_url)
        me_friend = friend_old_api.get("/api/auth/me").json_data
        friend_id = me_friend["user"]["id"]

        # Confirm non-admin friend cannot access admin API or admin panel
        self.assertEqual(friend_old_api.get("/api/admin/users").status, 403, "Non-admin member must receive 403 on /api/admin/users.")
        f_sheet = open_account_sheet(page_friend, timeout_ms=8000)
        self.assertNotRegex(
            f_sheet.inner_text(),
            r"초대\s*코드\s*재발급|비밀번호\s*초기화|계정\s*비활성화",
            "Non-admin AccountSheet must NOT expose admin moderation controls.",
        )
        f_sheet.get_by_role("button", name=re.compile(r"닫기|✕")).first.click()
        f_sheet.wait_for(state="hidden", timeout=4000)

        nav_to(page_friend, "지문")
        select_source(page_friend, "모의고사")
        select_passage_pill(page_friend, "18번")
        enter_recall_mode(page_friend, style="meaning")
        reveal_and_rate_recall(page_friend, rating="보통")
        exit_recall_mode(page_friend)

        wait_for_sync_state(
            friend_old_api,
            lambda s: bool(extract_pipeline_cards(s, "recall-meaning", "mock-2026-09-18")),
            page=page_friend,
            timeout_s=9.0,
            description="friend study progress persisted before password reset",
        )

        # 2) Admin opens AccountSheet and resets friend's password via UI
        page_admin = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(
            page_admin,
            self.base_url,
            username=admin_info["username"],
            password=admin_info["password"],
            dismiss_tutorial=True,
        )
        admin_sheet = open_account_sheet(page_admin, timeout_ms=8000)
        admin_sheet.get_by_role("tab", name="관리자", exact=True).click()
        friend_row = admin_sheet.locator(".admin-user-item").filter(has_text=f"@{friend_user}")
        friend_row.wait_for(state="visible", timeout=8000)
        admin_sheet_text = admin_sheet.inner_text()
        self.assertTrue(
            friend_user in admin_sheet_text or "복구친구" in admin_sheet_text,
            f"Admin AccountSheet member list must show registered friend {friend_user!r}: {admin_sheet_text[:500]}",
        )

        # Locate friend row and trigger password reset via UI (handle dialog/prompt or inline input)
        reset_btn = friend_row.get_by_role("button", name=re.compile(r"비밀번호|초기화|재설정|리셋")).first
        self.assertTrue(
            reset_btn.is_visible(),
            f"Admin AccountSheet must provide a password-reset button for member {friend_user!r}.",
        )

        # Support either window.prompt() or inline password input inside AccountSheet
        prompt_handled = {"called": False}

        def _on_dialog(dialog: Any) -> None:
            prompt_handled["called"] = True
            dialog.accept(friend_pw_2)

        page_admin.on("dialog", _on_dialog)
        reset_btn.click()
        page_admin.wait_for_timeout(300)
        page_admin.remove_listener("dialog", _on_dialog)

        if not prompt_handled["called"]:
            # Inline reset form appeared inside AccountSheet
            pw_inputs = admin_sheet.locator('input[type="password"], input[placeholder*="비밀번호"], input[placeholder*="PIN"]')
            self.assertGreater(
                pw_inputs.count(),
                0,
                "Clicking admin password reset neither opened a prompt nor revealed a new-password input field.",
            )
            pw_inputs.last.fill(friend_pw_2)
            confirm_btn = admin_sheet.get_by_role("button", name=re.compile(r"확인|저장|변경|초기화|적용")).last
            confirm_btn.click()
            page_admin.wait_for_timeout(400)

        # 3) Verify Friend's old session is IMMEDIATELY revoked (401)
        self.assertEqual(
            friend_old_api.get("/api/auth/me").status,
            401,
            "Friend's existing session cookie must fail with 401 immediately after admin password reset.",
        )

        # Reloading Friend's browser drops back to AuthScreen (no longer authenticated)
        page_friend.reload(wait_until="domcontentloaded")
        page_friend.locator('input[type="password"]').first.wait_for(state="visible", timeout=8000)

        # 4) Friend logs in with new password -> study progress 100% intact
        login_user_ui(page_friend, self.base_url, username=friend_user, password=friend_pw_2, dismiss_tutorial=True)
        friend_new_api = api_client_from_page(page_friend, self.base_url)
        sync_after_reset = friend_new_api.get("/api/sync")
        self.assertEqual(sync_after_reset.status, 200)
        self.assertTrue(
            extract_pipeline_cards(sync_after_reset.json_data, "recall-meaning", "mock-2026-09-18"),
            "Friend's FSRS study data must remain intact after admin password reset.",
        )

        # 5) Admin disables Friend via AccountSheet UI -> immediate lockout (401/403)
        disable_btn = friend_row.get_by_role("button", name=re.compile(r"비활성|정지|차단|잠금")).first
        self.assertTrue(
            disable_btn.is_visible(),
            f"Admin AccountSheet must expose disable/toggle button for member {friend_user!r}.",
        )
        disable_btn.click()
        page_admin.wait_for_timeout(400)

        self.assertIn(friend_new_api.get("/api/auth/me").status, (401, 403))
        self.assertIn(friend_new_api.get("/api/sync").status, (401, 403))
        locked_login = self.new_api_client().post(
            "/api/auth/login",
            json_body={"username": friend_user, "password": friend_pw_2},
        )
        self.assertEqual(
            locked_login.status,
            403,
            f"Disabled member login must return 403, got {locked_login.status}: {locked_login.text[:250]}",
        )

        # 6) Admin re-enables Friend via AccountSheet UI -> Friend logs back in cleanly with study data intact
        enable_btn = friend_row.get_by_role("button", name=re.compile(r"활성|해제|복구|허용")).first
        self.assertTrue(
            enable_btn.is_visible(),
            f"Admin AccountSheet must expose re-enable button for disabled member {friend_user!r}.",
        )
        enable_btn.click()
        page_admin.wait_for_timeout(400)

        page_friend_recovered = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(
            page_friend_recovered,
            self.base_url,
            username=friend_user,
            password=friend_pw_2,
            dismiss_tutorial=True,
        )
        recov_api = api_client_from_page(page_friend_recovered, self.base_url)
        recov_sync = recov_api.get("/api/sync")
        self.assertEqual(recov_sync.status, 200)
        self.assertTrue(
            extract_pipeline_cards(recov_sync.json_data, "recall-meaning", "mock-2026-09-18"),
            "Friend's study progress must survive disable -> re-enable cycle untouched.",
        )

    def test_t4_07_grade_change_non_destructive_fsrs_and_gradual_inflow(self) -> None:
        """T4-07: Grade round-trip 3 -> 1 -> 5 preserves all FSRS cards, hides Grade 2/3 at 1등급, and caps inflow at 15/day."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        username = self.unique_username("gr07")
        password = "pw_gr07_2026"
        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        register_user_ui(
            page,
            self.base_url,
            username=username,
            password=password,
            display_name="등급학생",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )

        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")

        # 1) Set Grade 3 and review the eligible cards in Mock 18번
        dlg = open_vocab_modal(page)
        dlg.get_by_role("button", name="3등급").first.click()
        page.wait_for_timeout(150)
        g3_active_count = dlg.locator(".mitem").count()
        self.assertGreaterEqual(g3_active_count, 2, "Mock 18번 at Grade 3 must have multiple active focus cards.")
        dlg.get_by_role("button", name="닫기").first.click()
        dlg.wait_for(state="hidden", timeout=4000)

        enter_recall_mode(page, style="meaning")
        for _ in range(g3_active_count):
            reveal_and_rate_recall(page, rating="보통")
        exit_recall_mode(page)

        storage_g3 = read_local_storage(page)
        cards_g3 = self._local_recall_cards(storage_g3, "mock-2026-09-18")
        self.assertEqual(len(cards_g3), g3_active_count, f"Expected an FSRS card for each reviewed expression, got {cards_g3}")
        rated_ids = set(cards_g3.keys())

        # 2) Upgrade to 1등급 -> Grade 2/3 cards hidden in UI, yet FSRS card count in storage NEVER shrinks
        dlg = open_vocab_modal(page)
        dlg.get_by_role("button", name="1등급").first.click()
        page.wait_for_timeout(200)
        g1_active_count = dlg.locator(".mitem").count()
        self.assertLess(
            g1_active_count,
            g3_active_count,
            f"Upgrading 3등급 -> 1등급 must hide Grade 2/3 cards (active count {g3_active_count} -> {g1_active_count}).",
        )
        storage_g1 = read_local_storage(page)
        cards_g1 = self._local_recall_cards(storage_g1, "mock-2026-09-18")
        self.assertTrue(
            rated_ids.issubset(set(cards_g1.keys())),
            f"Upgrading to 1등급 must NEVER delete existing FSRS cards! Missing: {rated_ids - set(cards_g1.keys())}",
        )

        # 3) Downgrade to 5등급 -> rated cards keep reps >= 1 & daily new inflow respects 15/day cap
        dlg.get_by_role("button", name="5등급").first.click()
        page.wait_for_timeout(200)
        g5_text = dlg.inner_text()
        cap_match = re.search(r"오늘\s*새\s*표현\s*(\d+)\s*/\s*15", g5_text)
        self.assertIsNotNone(cap_match, f"Expected '오늘 새 표현 X / 15' indicator at 5등급: {g5_text[:300]}")
        assert cap_match is not None
        self.assertLessEqual(int(cap_match.group(1)), 15, "Daily new inflow must cap at 15/day.")

        dlg.get_by_role("button", name="닫기").first.click()
        dlg.wait_for(state="hidden", timeout=4000)

        storage_g5 = read_local_storage(page)
        cards_g5 = self._local_recall_cards(storage_g5, "mock-2026-09-18")
        for cid in rated_ids:
            self.assertIn(cid, cards_g5, f"Card {cid} missing after 3 -> 1 -> 5 grade round-trip.")
            self.assertGreaterEqual(int(cards_g5[cid].get("reps", 0)), 1, f"Card {cid} lost reps after grade round-trip.")

        # 4) Sync to D1 & reload -> confirm grade 5 and all rated cards persist
        api = api_client_from_page(page, self.base_url)
        wait_for_sync_state(
            api,
            lambda s: (s.get("userState") or {}).get("userGrade") == 5
            and rated_ids.issubset(set(extract_pipeline_cards(s, "recall-meaning", "mock-2026-09-18").keys())),
            page=page,
            timeout_s=9.0,
            description="userGrade=5 and preserved FSRS cards synced to D1",
        )
        page.reload(wait_until="domcontentloaded")
        page.get_by_role("navigation", name="주요 메뉴").first.wait_for(state="visible", timeout=10000)
        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")
        cards_reloaded = self._local_recall_cards(read_local_storage(page), "mock-2026-09-18")
        for cid in rated_ids:
            self.assertIn(cid, cards_reloaded)
            self.assertGreaterEqual(int(cards_reloaded[cid].get("reps", 0)), 1)

    def test_t4_08_ultra_narrow_360_full_app_visual_ergonomics_and_tutorial_replay(self) -> None:
        """T4-08 (360x740): Full-app visual & ergonomics sweep (Home, Mock, Textbook 2과, 체화 CLS, 27-sent Arrange, Modals, Tutorial Replay)."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        username = self.unique_username("mob360")
        password = "pw_mob360_2026"

        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        register_user_ui(
            page,
            self.base_url,
            username=username,
            password=password,
            display_name="모바일360",
            invite_code=invite_code,
            dismiss_tutorial=False,
        )

        # Complete first-visit tutorial on 360x740
        tut_dlg = wait_for_tutorial_dialog(page, timeout_ms=5000)
        assert_no_horizontal_overflow(page, label="T4-08 Initial Tutorial 360px")
        complete_tutorial(page, dialog=tut_dlg)

        # 1) Home at 360x740
        assert_viewport_health(page, label="T4-08 Home 360px")
        self.assertEqual(page.locator("aside").count(), 0, "Sidebar (<aside>) is forbidden on all viewports.")
        header_box = page.locator("header").first.bounding_box()
        self.assertIsNotNone(header_box)
        assert header_box is not None
        self.assertLessEqual(header_box["x"] + header_box["width"], 361.0, f"Header overflows 360px: {header_box}")
        nav_btns = page.get_by_role("navigation", name="주요 메뉴").get_by_role("button")
        self.assertEqual(nav_btns.count(), 3, "Top header nav must have three study tabs (홈/지문/유형연습).")
        assert_min_tap_targets(page, nav_btns, min_px=44.0, label="T4-08 Header Nav Tabs 360px")
        utility_btns = page.get_by_role("group", name="빠른 도구").get_by_role("button")
        self.assertEqual(utility_btns.count(), 3)
        assert_min_tap_targets(page, utility_btns, min_px=44.0, label="T4-08 Header Utilities 360px")

        home_text = page.locator("body").inner_text()
        self.assertNotRegex(home_text, RE_LEGACY_TITLE_JUDGEMENT)
        self.assertNotRegex(home_text, RE_CORRUPT_SUBHEADING)

        # 2) Mock Passage (18번) at 360x740 -> 2-col .sheet.lr preserved + unclipped dock
        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")
        assert_viewport_health(page, label="T4-08 Mock Passage 18번 360px")
        assert_two_column_lr(page, label="T4-08 Mock Passage 18번 2-col 360px")
        assert_min_tap_targets(page, ".dock button", min_px=44.0, label="T4-08 Reading Dock 360px")

        # 3) 체화 (해석 & 빈칸) -> 0px CLS + 2-col + unclipped rating dock
        enter_recall_mode(page, style="meaning")
        assert_viewport_health(page, label="T4-08 Recall Meaning 360px")
        assert_two_column_lr(page, label="T4-08 Recall Meaning 2-col 360px")
        dock = page.locator(".dock").first
        cls_m = measure_recall_cls(
            page,
            lambda: dock.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_m, label="T4-08 Recall Meaning CLS 360px")
        assert_dock_within_viewport(page, label="T4-08 Recall Meaning Rating Dock 360px")
        dock.get_by_role("button", name=re.compile(r"보통")).first.click()
        page.wait_for_timeout(180)

        enter_recall_mode(page, style="cloze")
        cls_c = measure_recall_cls(
            page,
            lambda: dock.get_by_role("button", name=re.compile(r"정답\s*보기")).first.click(),
        )
        assert_recall_cls_zero(cls_c, label="T4-08 Recall Cloze CLS 360px")
        assert_dock_within_viewport(page, label="T4-08 Recall Cloze Rating Dock 360px")
        dock.get_by_role("button", name=re.compile(r"보통")).first.click()
        page.wait_for_timeout(180)
        exit_recall_mode(page)

        # 4) Textbook 2과 Passage (60 sentences, 3 subheadings) at 360x740
        select_source(page, "교과서")
        select_passage_pill(page, "2과")
        assert_viewport_health(page, label="T4-08 Textbook 2과 Passage 360px")
        assert_two_column_lr(page, label="T4-08 Textbook 2과 2-col 360px")
        tb_text = page.locator(".sheet").first.inner_text()
        for subhead in ("Science Is for Everyone", "Classifying Galaxies", "Chasing Steve"):
            self.assertIn(subhead, tb_text, f"Textbook 2과 missing subheading {subhead!r} on 360x740.")

        # 5) VocabManagerModal (Active / Trash / Level Test) at 360x740
        v_dlg = open_vocab_modal(page)
        assert_viewport_health(page, label="T4-08 VocabManager Active 360px")
        for tab_pat in (r"휴지통", r"수준\s*테스트"):
            v_dlg.get_by_role("tab", name=re.compile(tab_pat)).or_(
                v_dlg.get_by_role("button", name=re.compile(tab_pat))
            ).first.click()
            page.wait_for_timeout(150)
            assert_viewport_health(page, label=f"T4-08 VocabManager {tab_pat} 360px")
        v_dlg.get_by_role("button", name="닫기").first.click()
        v_dlg.wait_for(state="hidden", timeout=4000)

        # 6) Practice -> 27-sentence 무작위 배열 (2과 · Classifying Galaxies) at 360x740
        nav_to(page, "유형연습")
        select_source(page, "교과서")
        select_practice_tab(page, "무작위 배열")
        select_practice_section(page, re.compile(r"Classifying Galaxies"))
        assert_viewport_health(page, label="T4-08 27-Sentence Arrange Classifying Galaxies 360px")

        first_opt = page.locator(".opt-list .opt").first
        first_opt.wait_for(state="visible", timeout=6000)
        first_opt_box = first_opt.bounding_box()
        self.assertIsNotNone(first_opt_box)
        assert first_opt_box is not None
        # Slots must be collapsed/compact so first option card isn't buried beneath a 1,600px wall of 27 empty boxes
        self.assertLess(
            first_opt_box["y"],
            740 * 1.5,
            f"27-sentence '2과 · Classifying Galaxies' buried first option at y={first_opt_box['y']:.1f}px on 360x740 "
            "(empty slots must be collapsed for mobile ergonomics).",
        )
        self.assertGreaterEqual(first_opt_box["height"], 43.5, f"Arrange option tap target height < 44px: {first_opt_box}")

        # 7) Practice -> 제목·주장 & 어휘 변형 at 360x740
        select_source(page, "모의고사")
        select_practice_tab(page, RE_TITLE_CLAIM)
        assert_viewport_health(page, label="T4-08 Practice 제목·주장 360px")
        answer_title_claim_question(page, lang="en", choice_index=0)
        assert_viewport_health(page, label="T4-08 Practice 제목·주장 Graded 360px")

        select_practice_tab(page, "어휘 변형")
        select_practice_section(page, "18번")
        assert_viewport_health(page, label="T4-08 Practice 어휘 변형 360px")
        complete_vocab_transform_once(page, select_count=1)
        assert_viewport_health(page, label="T4-08 Practice 어휘 변형 Graded 360px")

        # 8) AccountSheet at 360x740
        acct_sheet = open_account_sheet(page, timeout_ms=8000)
        assert_viewport_health(page, label="T4-08 AccountSheet 360px")
        acct_sheet.get_by_role("button", name=re.compile(r"닫기|✕")).first.click()
        acct_sheet.wait_for(state="hidden", timeout=4000)

        # 9) Tutorial Replay from Header '?' at 360x740
        replay_dlg = open_tutorial_from_header(page, timeout_ms=5000)
        self.assertRegex(replay_dlg.inner_text(), r"1\s*/\s*9", "Header '?' tutorial replay must open at Step 1 / 9.")
        assert_viewport_health(page, label="T4-08 Tutorial Replay 360px")
        assert_min_tap_targets(
            page,
            replay_dlg.get_by_role("button", name=re.compile(r"다음|건너뛰기|닫기")),
            min_px=44.0,
            label="T4-08 Tutorial Replay CTA 360px",
        )
        # Dismiss cleanly
        close_btn = replay_dlg.get_by_role("button", name=re.compile(r"건너뛰기|닫기|✕"))
        if close_btn.count() > 0:
            close_btn.first.click()
        else:
            page.keyboard.press("Escape")
        replay_dlg.wait_for(state="hidden", timeout=4000)
        assert_cobalt_theme(page, label="T4-08 Final Cobalt Check 360px")

    @staticmethod
    def _local_recall_cards(storage: dict[str, str], passage_id: str) -> dict[str, Any]:
        cards: dict[str, Any] = {}
        for k, raw in storage.items():
            if "readon-fsrs:recall-meaning" in k and passage_id in k:
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, dict) and isinstance(parsed.get("cards"), dict):
                        cards.update(parsed["cards"])
                except ValueError:
                    pass
        return cards
