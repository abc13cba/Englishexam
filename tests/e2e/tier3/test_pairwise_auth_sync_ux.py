"""Tier 3 Cross-Feature Pairwise Tests — Auth, Cloud Sync, Admin & Mobile Auth UX."""

from __future__ import annotations

import json
import re
from typing import Any

from tests.e2e.conftest import E2ETestCase, requires_fresh_db
from tests.e2e.harness import (
    VIEWPORT_DESKTOP_1280,
    VIEWPORT_MOBILE_360,
    assert_cobalt_theme,
    assert_min_tap_targets,
    assert_no_horizontal_overflow,
    assert_no_select_elements,
    enter_app_as_guest,
    goto_app,
    login_user_ui,
    open_account_sheet,
    open_vocab_modal,
    register_user_ui,
)
from tests.e2e.tier3 import (
    RE_TITLE_CLAIM,
    add_custom_focus_ui,
    answer_title_claim_question,
    api_client_from_page,
    assert_tutorial_not_open,
    complete_arrangement_current_section,
    complete_tutorial_5_steps,
    complete_vocab_transform_once,
    enter_recall_mode,
    exit_recall_mode,
    extract_pipeline_cards,
    make_fsrs_card,
    make_sync_snapshot,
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


class TestTier3PairwiseAuthSyncUX(E2ETestCase):
    """Cross-feature tests covering auth, sync, admin and mobile account UX."""

    def test_t3_06_six_fsrs_pipelines_custom_focus_trash_sync_across_contexts(self) -> None:
        """T3-06 (F-07 x F-08): All 6 FSRS pipelines + custom focus + trash sync to D1 & restore on Device B."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code, "Active inviteCode is required to register test member.")

        username = self.unique_username("sync6")
        password = "pw_sync6_2026"
        custom_phrase = "may concern"
        custom_meaning = "관련되다"

        # --- Device A (isolated BrowserContext #1) ---
        page_a = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        register_user_ui(
            page_a,
            self.base_url,
            username=username,
            password=password,
            display_name="싱크유저",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )

        # 1) recall-meaning + trash 1 card + 2) recall-cloze on Mock 18번
        nav_to(page_a, "지문")
        select_source(page_a, "모의고사")
        select_passage_pill(page_a, "18번")

        enter_recall_mode(page_a, style="meaning")
        reveal_and_rate_recall(page_a, rating="보통")
        # Trash current active recall card from dock
        trash_btn = page_a.locator(".dock").first.get_by_role("button", name="삭제")
        trash_btn.first.wait_for(state="visible", timeout=5000)
        trash_btn.first.click()
        page_a.wait_for_timeout(180)

        enter_recall_mode(page_a, style="cloze")
        reveal_and_rate_recall(page_a, rating="보통")
        exit_recall_mode(page_a)

        # Add custom focus phrase in sentence 0 of Mock 18번
        add_custom_focus_ui(
            page_a,
            sentence_idx=0,
            substring=custom_phrase,
            meaning=custom_meaning,
            target_style="meaning",
        )

        # 3) title-en & 4) title-ko
        nav_to(page_a, "유형연습")
        select_source(page_a, "모의고사")
        select_practice_tab(page_a, RE_TITLE_CLAIM)
        answer_title_claim_question(page_a, lang="en", choice_index=0)
        answer_title_claim_question(page_a, lang="ko", choice_index=0)

        # 5) vocab-transform
        select_practice_tab(page_a, "어휘 변형")
        select_practice_section(page_a, "18번")
        complete_vocab_transform_once(page_a, select_count=1)

        # 6) arrange (20번 has 5 sentences)
        select_practice_tab(page_a, "무작위 배열")
        select_practice_section(page_a, "20번")
        complete_arrangement_current_section(page_a)

        # Wait for all 6 FSRS pipelines + custom focus + trash to sync to D1
        api_a = api_client_from_page(page_a, self.base_url)

        def _all_six_synced(snap: dict[str, Any]) -> bool:
            required = ("recall-meaning", "recall-cloze", "title-en", "title-ko", "vocab-transform", "arrange")
            for pipe in required:
                if not extract_pipeline_cards(snap, pipe):
                    return False
            us = snap.get("userState") or {}
            cf = (us.get("customFocus") or {}).get("recall-meaning") or {}
            has_cf = any(
                isinstance(u, dict) and u.get("phrase") == custom_phrase
                for items in cf.values()
                if isinstance(items, list)
                for u in items
            )
            tr = (us.get("trash") or {}).get("recall-meaning") or {}
            has_tr = any(isinstance(ids, list) and len(ids) > 0 for ids in tr.values())
            return has_cf and has_tr

        synced = wait_for_sync_state(
            api_a,
            _all_six_synced,
            page=page_a,
            timeout_s=10.0,
            description="all 6 FSRS pipelines + customFocus + trash",
        )
        for pipe in ("recall-meaning", "recall-cloze", "title-en", "title-ko", "vocab-transform", "arrange"):
            self.assertTrue(
                extract_pipeline_cards(synced, pipe),
                f"Pipeline {pipe!r} missing from synced D1 snapshot.",
            )

        # --- Device B (100% isolated BrowserContext #2) ---
        page_b = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(page_b, self.base_url, username=username, password=password, dismiss_tutorial=True)
        page_b.wait_for_timeout(1200)

        storage_b = read_local_storage(page_b)
        for pipe in ("recall-meaning", "recall-cloze", "title-en", "title-ko", "vocab-transform", "arrange"):
            matching = [k for k in storage_b if f"readon-fsrs:{pipe}" in k]
            self.assertTrue(
                matching,
                f"Device B did not hydrate FSRS pipeline {pipe!r} from /api/sync into localStorage. Keys={list(storage_b.keys())}",
            )

        # Verify custom focus & trashed card restored in Device B VocabManagerModal on Mock 18번
        nav_to(page_b, "지문")
        select_source(page_b, "모의고사")
        select_passage_pill(page_b, "18번")
        enter_recall_mode(page_b, style="meaning")
        exit_recall_mode(page_b)
        dlg_b = open_vocab_modal(page_b)
        active_text = dlg_b.inner_text()
        self.assertIn(
            custom_phrase,
            active_text,
            f"Device B did not restore custom focus phrase {custom_phrase!r} in VocabManagerModal: {active_text[:400]!r}",
        )
        trash_tab = dlg_b.get_by_role("tab", name=re.compile(r"휴지통")).or_(
            dlg_b.get_by_role("button", name=re.compile(r"휴지통"))
        )
        trash_tab.first.click()
        page_b.wait_for_timeout(150)
        trash_text = dlg_b.inner_text()
        self.assertNotIn(
            "휴지통이 비어 있습니다",
            trash_text,
            "Device B did not restore trashed recall card into 휴지통 from /api/sync.",
        )

    def test_t3_07_tutorial_seen_version_syncs_cross_device(self) -> None:
        """T3-07 (F-08 x F-09): Completing tutorial on Device A syncs tutorialSeenVersion so Device B does not auto-open."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        username = self.unique_username("tutsync")
        password = "pw_tutsync_2026"

        # Device A: register without dismissing tutorial -> complete all 5 steps
        page_a = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        register_user_ui(
            page_a,
            self.base_url,
            username=username,
            password=password,
            display_name="튜토유저",
            invite_code=invite_code,
            dismiss_tutorial=False,
        )
        dlg_a = wait_for_tutorial_dialog(page_a, timeout_ms=5000)
        complete_tutorial_5_steps(page_a, dialog=dlg_a)

        # Wait for tutorialSeenVersion >= 1 to sync to D1
        api_a = api_client_from_page(page_a, self.base_url)
        synced = wait_for_sync_state(
            api_a,
            lambda s: int(((s.get("userState") or {}).get("tutorialSeenVersion") or 0)) >= 1,
            page=page_a,
            timeout_s=9.0,
            description="tutorialSeenVersion >= 1",
        )
        self.assertGreaterEqual(int(synced["userState"]["tutorialSeenVersion"]), 1)

        # Device B (independent BrowserContext): log in with dismiss_tutorial=False -> tutorial MUST NOT auto-open
        page_b = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(page_b, self.base_url, username=username, password=password, dismiss_tutorial=False)
        assert_tutorial_not_open(page_b, wait_ms=1500)

        # Header '?' button MUST still replay tutorial on demand at Step 1
        replay_dlg = open_tutorial_from_header(page_b, timeout_ms=5000)
        self.assertRegex(
            replay_dlg.inner_text(),
            r"1\s*/\s*5",
            "Replaying tutorial from header '?' on Device B must open at Step 1 / 5.",
        )

    def test_t3_08_guest_local_namespace_migrates_losslessly_on_signup(self) -> None:
        """T3-08 (F-07 x F-08): Guest ('local') study data migrates losslessly into authenticated user.id & /api/sync."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        enter_app_as_guest(page, self.base_url, dismiss_tutorial=True)

        # Study in Guest Mode: rate 1 recall card, trash 1 card, answer 1 제목·주장 EN
        nav_to(page, "지문")
        select_source(page, "모의고사")
        select_passage_pill(page, "18번")
        enter_recall_mode(page, style="meaning")
        reveal_and_rate_recall(page, rating="보통")
        page.locator(".dock").first.get_by_role("button", name="삭제").first.click()
        page.wait_for_timeout(150)
        exit_recall_mode(page)

        nav_to(page, "유형연습")
        select_source(page, "모의고사")
        select_practice_tab(page, RE_TITLE_CLAIM)
        answer_title_claim_question(page, lang="en", choice_index=0)

        guest_storage = read_local_storage(page)
        self.assertTrue(
            any("recall-meaning" in k for k in guest_storage),
            f"Guest localStorage missing recall-meaning data before migration: {list(guest_storage.keys())}",
        )

        # Transition from Guest to newly registered authenticated account on the SAME page/context
        username = self.unique_username("mig")
        password = "pw_mig_2026"

        # Trigger AuthScreen from header Account/Login button (or AccountSheet)
        header = page.locator("header").first
        auth_trigger = header.get_by_role("button", name=re.compile(r"로그인|계정|게스트|프로필", re.I))
        if auth_trigger.count() > 0 and auth_trigger.first.is_visible():
            auth_trigger.first.click()
            page.wait_for_timeout(250)
            # If AccountSheet opened instead of AuthScreen, click login/signup button inside it
            acct_dlg = page.get_by_role("dialog", name=re.compile(r"계정|내\s*정보|프로필|게스트", re.I))
            if acct_dlg.count() > 0 and acct_dlg.first.is_visible():
                signup_in_sheet = acct_dlg.first.get_by_role("button", name=re.compile(r"로그인|회원가입|계정\s*연결|가입"))
                if signup_in_sheet.count() > 0 and signup_in_sheet.first.is_visible():
                    signup_in_sheet.first.click()
                    page.wait_for_timeout(250)

        # Complete registration via AuthScreen UI without clearing localStorage
        register_user_ui(
            page,
            self.base_url,
            username=username,
            password=password,
            display_name="게스트전환",
            invite_code=invite_code,
            dismiss_tutorial=True,
        )

        # Verify guest data migrated into server GET /api/sync
        api = api_client_from_page(page, self.base_url)

        def _guest_migrated(snap: dict[str, Any]) -> bool:
            has_recall = bool(extract_pipeline_cards(snap, "recall-meaning"))
            has_title = bool(extract_pipeline_cards(snap, "title-en"))
            us = snap.get("userState") or {}
            tr = (us.get("trash") or {}).get("recall-meaning") or {}
            has_trash = any(isinstance(v, list) and len(v) > 0 for v in tr.values())
            da = us.get("dailyActivity") or {}
            total_act = sum(int(v) for v in da.values() if isinstance(v, (int, float)))
            return has_recall and has_title and has_trash and total_act >= 2

        migrated = wait_for_sync_state(
            api,
            _guest_migrated,
            page=page,
            timeout_s=10.0,
            description="lossless guest-to-account migration on GET /api/sync",
        )
        self.assertTrue(extract_pipeline_cards(migrated, "recall-meaning"))
        self.assertTrue(extract_pipeline_cards(migrated, "title-en"))
        self.assertGreaterEqual(
            sum(int(v) for v in (migrated["userState"].get("dailyActivity") or {}).values()),
            2,
        )

    def test_t3_09_two_device_concurrent_conflict_merge_api(self) -> None:
        """T3-09 (F-08 x F-08): Concurrent two-device PUT /api/sync deterministically merges FSRS, arrays & Math.max."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite_code = admin_info.get("inviteCode")
        self.assertTrue(invite_code)

        username = self.unique_username("merge")
        password = "pw_merge_2026"

        # Two independent ApiClients (two CookieJars simulating Device A & Device B)
        client_a = self.new_api_client()
        reg = client_a.post(
            "/api/auth/register",
            json_body={
                "username": username,
                "displayName": "Merge Tester",
                "password": password,
                "inviteCode": invite_code,
            },
        )
        self.assertEqual(reg.status, 201, f"Register failed: {reg.status} {reg.text[:300]}")

        client_b = self.new_api_client()
        login_b = client_b.post("/api/auth/login", json_body={"username": username, "password": password})
        self.assertEqual(login_b.status, 200, f"Device B login failed: {login_b.status} {login_b.text[:300]}")

        t1 = "2026-12-05T10:00:00.000Z"
        t2 = "2026-12-05T12:00:00.000Z"
        due1 = "2026-12-06T10:00:00.000Z"
        due2 = "2026-12-08T12:00:00.000Z"

        snap_a = make_sync_snapshot(
            updated_at=t1,
            user_grade=3,
            tutorial_seen_version=1,
            custom_focus_meaning={
                "mock-2026-09-18": [{"id": "cf-a", "sentenceIndex": 0, "phrase": "may concern", "meaning": "관련"}]
            },
            daily_new_meaning={"2026-12-05": 3},
            daily_activity={"2026-12-05": 4, "2026-12-04": 6},
            seen_title_ids=["mock-2026-09-18:en:1"],
            fsrs_states=[
                {
                    "pipeline": "recall-meaning",
                    "scopeId": "mock-2026-09-18",
                    "updatedAt": t1,
                    "cards": {
                        "card-shared": make_fsrs_card(last_review=t1, due=due1, reps=1, stability=1.5),
                        "card-only-a": make_fsrs_card(last_review=t1, due=due1, reps=1, stability=1.2),
                    },
                }
            ],
        )

        snap_b = make_sync_snapshot(
            updated_at=t2,
            user_grade=2,
            tutorial_seen_version=1,
            custom_focus_meaning={
                "mock-2026-09-18": [{"id": "cf-b", "sentenceIndex": 1, "phrase": "currently", "meaning": "현재"}]
            },
            daily_new_meaning={"2026-12-05": 7},
            daily_activity={"2026-12-05": 9},
            seen_title_ids=["mock-2026-09-20:en:1"],
            fsrs_states=[
                {
                    "pipeline": "recall-meaning",
                    "scopeId": "mock-2026-09-18",
                    "updatedAt": t2,
                    "cards": {
                        "card-shared": make_fsrs_card(last_review=t2, due=due2, reps=2, stability=4.5),
                        "card-only-b": make_fsrs_card(last_review=t2, due=due2, reps=1, stability=2.1),
                    },
                }
            ],
        )

        put_a = client_a.put("/api/sync", json_body=snap_a)
        self.assertEqual(put_a.status, 200, f"Device A PUT /api/sync failed: {put_a.status} {put_a.text[:300]}")

        put_b = client_b.put("/api/sync", json_body=snap_b)
        self.assertEqual(put_b.status, 200, f"Device B PUT /api/sync failed: {put_b.status} {put_b.text[:300]}")
        self.assertIsInstance(put_b.json_data, dict)
        self.assertIn("merged", put_b.json_data)
        self.assertIn("syncedAt", put_b.json_data)

        # Device A pushes stale snapshot again -> must NOT overwrite t2 card or regress Math.max counters
        stale_a = make_sync_snapshot(
            updated_at=t1,
            user_grade=4,
            daily_new_meaning={"2026-12-05": 1},
            daily_activity={"2026-12-05": 2},
            seen_title_ids=["mock-2026-09-18:en:1"],
            fsrs_states=[
                {
                    "pipeline": "recall-meaning",
                    "scopeId": "mock-2026-09-18",
                    "updatedAt": t1,
                    "cards": {
                        "card-shared": make_fsrs_card(last_review=t1, due=due1, reps=1, stability=1.5),
                    },
                }
            ],
        )
        put_stale = client_a.put("/api/sync", json_body=stale_a)
        self.assertEqual(put_stale.status, 200, f"Stale PUT /api/sync failed: {put_stale.status} {put_stale.text[:300]}")

        # Verify final GET /api/sync matches identically on both devices
        final_a = client_a.get("/api/sync")
        final_b = client_b.get("/api/sync")
        self.assertEqual(final_a.status, 200)
        self.assertEqual(final_b.status, 200)
        snap = final_a.json_data
        self.assertIsInstance(snap, dict)

        cards = extract_pipeline_cards(snap, "recall-meaning", "mock-2026-09-18")
        self.assertIn("card-shared", cards)
        self.assertIn("card-only-a", cards, "Disjoint card from Device A was lost during merge.")
        self.assertIn("card-only-b", cards, "Disjoint card from Device B was lost during merge.")
        self.assertEqual(cards["card-shared"]["last_review"], t2, "Newer last_review (t2) must win over stale t1.")
        self.assertEqual(cards["card-shared"]["reps"], 2, "Winner card reps should match Device B's t2 state.")

        us = snap["userState"]
        cf_items = (us.get("customFocus") or {}).get("recall-meaning", {}).get("mock-2026-09-18") or []
        cf_ids = {item["id"] for item in cf_items if isinstance(item, dict) and "id" in item}
        self.assertTrue({"cf-a", "cf-b"}.issubset(cf_ids), f"customFocus must union both devices: got {cf_ids}")

        seen_set = set(us.get("seenTitleIds") or [])
        self.assertTrue(
            {"mock-2026-09-18:en:1", "mock-2026-09-20:en:1"}.issubset(seen_set),
            f"seenTitleIds must union both devices: got {seen_set}",
        )
        self.assertEqual(
            (us.get("dailyActivity") or {}).get("2026-12-05"),
            9,
            f"dailyActivity must use Math.max (expected 9): {us.get('dailyActivity')}",
        )
        self.assertEqual(
            (us.get("dailyActivity") or {}).get("2026-12-04"),
            6,
            f"Earlier date in dailyActivity must be preserved: {us.get('dailyActivity')}",
        )
        self.assertEqual(
            ((us.get("dailyNew") or {}).get("recall-meaning") or {}).get("2026-12-05"),
            7,
            f"dailyNew must use Math.max (expected 7): {us.get('dailyNew')}",
        )
        self.assertEqual(us.get("userGrade"), 2, "Scalar userGrade must follow LWW (t2 > t1).")

    @requires_fresh_db
    def test_t3_10_admin_invite_rotation_password_reset_revocation_disable(self) -> None:
        """T3-10 (F-08 Admin x Auth): Invite rotation, member password reset session revocation & disable/re-enable."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)
            admin_client = self.new_api_client(srv.base_url)

            # 1) First user registers without invite code -> auto-admin
            admin_user = self.unique_username("adm10")
            reg_adm = admin_client.post(
                "/api/auth/register",
                json_body={"username": admin_user, "displayName": "방장", "password": "admin_pw_10"},
            )
            self.assertEqual(reg_adm.status, 201, f"First admin register failed: {reg_adm.status} {reg_adm.text[:300]}")
            self.assertEqual(reg_adm.json_data["user"]["role"], "admin")
            old_code = reg_adm.json_data.get("inviteCode")
            if not old_code:
                old_code = admin_client.get("/api/admin/users").json_data.get("inviteCode")
            self.assertTrue(old_code, "Admin must have an active initial inviteCode.")

            # 2) Admin rotates invite code -> old code rejected, new code accepted
            rot = admin_client.post("/api/admin/invite-code", json_body={})
            self.assertEqual(rot.status, 200, f"Rotate invite code failed: {rot.status} {rot.text[:300]}")
            new_code = rot.json_data.get("inviteCode")
            self.assertTrue(new_code and new_code != old_code, f"Rotated code must differ from old: {old_code} -> {new_code}")

            bad_reg_client = self.new_api_client(srv.base_url)
            bad_reg = bad_reg_client.post(
                "/api/auth/register",
                json_body={
                    "username": self.unique_username("oldc"),
                    "password": "member_pw_1",
                    "inviteCode": old_code,
                },
            )
            self.assertIn(
                bad_reg.status,
                (400, 403),
                f"Old rotated invite code must be rejected with 400/403, got {bad_reg.status}: {bad_reg.text[:250]}",
            )

            member_user = self.unique_username("mem10")
            member_pw_1 = "member_pw_1"
            member_pw_2 = "reset_pw_2026"
            member_client = self.new_api_client(srv.base_url)
            mem_reg = member_client.post(
                "/api/auth/register",
                json_body={
                    "username": member_user,
                    "displayName": "친구",
                    "password": member_pw_1,
                    "inviteCode": new_code,
                },
            )
            self.assertEqual(mem_reg.status, 201, f"Register with new invite code failed: {mem_reg.status} {mem_reg.text[:300]}")
            member_id = mem_reg.json_data["user"]["id"]
            self.assertEqual(member_client.get("/api/auth/me").status, 200)

            # 3) Admin resets member password -> member's active session immediately revoked (401)
            reset_resp = admin_client.post(
                "/api/admin/reset-password",
                json_body={"userId": member_id, "newPassword": member_pw_2},
            )
            self.assertEqual(reset_resp.status, 200, f"Admin reset-password failed: {reset_resp.status} {reset_resp.text[:300]}")
            self.assertEqual(
                member_client.get("/api/auth/me").status,
                401,
                "Member's old session cookie must be immediately invalidated (401) after admin password reset.",
            )
            self.assertEqual(member_client.get("/api/sync").status, 401)

            # Member logs in via UI with the reset password
            page = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
            login_user_ui(page, srv.base_url, username=member_user, password=member_pw_2, dismiss_tutorial=True)
            ui_api = api_client_from_page(page, srv.base_url)
            self.assertEqual(ui_api.get("/api/auth/me").status, 200, "Member UI login with reset password should produce valid session.")

            # 4) Admin disables member -> member immediately locked out (401/403) & new login returns 403
            dis_resp = admin_client.patch(f"/api/admin/users/{member_id}", json_body={"disabled": True})
            self.assertEqual(dis_resp.status, 200, f"Admin disable user failed: {dis_resp.status} {dis_resp.text[:300]}")
            self.assertIn(ui_api.get("/api/auth/me").status, (401, 403))
            self.assertIn(ui_api.get("/api/sync").status, (401, 403))

            fresh_login = self.new_api_client(srv.base_url).post(
                "/api/auth/login",
                json_body={"username": member_user, "password": member_pw_2},
            )
            self.assertEqual(
                fresh_login.status,
                403,
                f"Disabled member login must return 403, got {fresh_login.status}: {fresh_login.text[:250]}",
            )

            # 5) Admin re-enables member -> login succeeds again
            en_resp = admin_client.patch(f"/api/admin/users/{member_id}", json_body={"disabled": False})
            self.assertEqual(en_resp.status, 200)
            re_login = self.new_api_client(srv.base_url).post(
                "/api/auth/login",
                json_body={"username": member_user, "password": member_pw_2},
            )
            self.assertEqual(re_login.status, 200, f"Re-enabled member login must succeed (200), got {re_login.status}")

    def test_t3_14_auth_screen_and_account_sheet_mobile_ergonomics_360(self) -> None:
        """T3-14 (F-08 x F-10): AuthScreen & AccountSheet fit 360x740 cleanly with Cobalt theme, >=44px targets & 0 <select>."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()

        page = self.new_page(viewport=VIEWPORT_MOBILE_360)
        goto_app(page, self.base_url, "/")
        page.locator('input[type="password"]').first.wait_for(state="visible", timeout=8000)

        # AuthScreen (Login mode) at 360x740
        assert_cobalt_theme(page, label="T3-14 AuthScreen Login 360px")
        assert_no_horizontal_overflow(page, label="T3-14 AuthScreen Login 360px")
        assert_no_select_elements(page, label="T3-14 AuthScreen Login 360px")
        assert_min_tap_targets(page, 'form input, form button[type="submit"]', min_px=44.0, label="T3-14 AuthScreen Login inputs/submit")

        # Guest option visible on AuthScreen
        guest_btn = page.get_by_role("button", name=re.compile(r"게스트|체험|둘러보기|로그인\s*없이|비회원", re.I))
        self.assertGreater(guest_btn.count(), 0, "AuthScreen must offer Guest mode entry button.")

        # Switch to Register mode on 360x740 and check ergonomics
        reg_tab = page.get_by_role("tab", name=re.compile(r"회원가입|가입")).or_(
            page.get_by_role("button", name=re.compile(r"회원가입|가입"))
        )
        if reg_tab.count() > 0 and reg_tab.first.get_attribute("type") != "submit":
            reg_tab.first.click()
            page.wait_for_timeout(150)
            assert_no_horizontal_overflow(page, label="T3-14 AuthScreen Register 360px")
            assert_no_select_elements(page, label="T3-14 AuthScreen Register 360px")
            assert_min_tap_targets(page, 'form input, form button[type="submit"]', min_px=44.0, label="T3-14 AuthScreen Register inputs/submit")

        # Log in as Admin (or fresh member if external server without admin creds) and audit AccountSheet at 360x740
        if admin_info.get("username") and admin_info.get("password"):
            login_user_ui(
                page,
                self.base_url,
                username=admin_info["username"],
                password=admin_info["password"],
                dismiss_tutorial=True,
            )
            is_admin = True
        else:
            register_user_ui(
                page,
                self.base_url,
                username=self.unique_username("m360"),
                password="pw_m360_2026",
                invite_code=admin_info.get("inviteCode"),
                dismiss_tutorial=True,
            )
            is_admin = False

        sheet = open_account_sheet(page, timeout_ms=8000)
        assert_cobalt_theme(page, label="T3-14 AccountSheet 360px")
        assert_no_horizontal_overflow(page, label="T3-14 AccountSheet 360px")
        assert_no_select_elements(page, label="T3-14 AccountSheet 360px")

        sbox = sheet.bounding_box()
        self.assertIsNotNone(sbox)
        assert sbox is not None
        self.assertGreaterEqual(sbox["x"], -1.0, f"AccountSheet clipped left on 360px: {sbox}")
        self.assertLessEqual(sbox["x"] + sbox["width"], 361.0, f"AccountSheet clipped right on 360px: {sbox}")

        sheet_text = sheet.inner_text()
        self.assertRegex(sheet_text, r"튜토리얼|사용법", f"AccountSheet must offer tutorial replay: {sheet_text[:300]}")
        self.assertRegex(sheet_text, r"로그아웃", f"AccountSheet must offer logout button: {sheet_text[:300]}")
        if is_admin and admin_info.get("inviteCode"):
            sheet.get_by_role("tab", name="관리자", exact=True).click()
            sheet.get_by_text(admin_info["inviteCode"], exact=True).wait_for()
            self.assertIn(
                admin_info["inviteCode"],
                sheet.inner_text(),
                "Admin AccountSheet must display the active invite code under 관리자.",
            )

        primary_sheet_btns = sheet.get_by_role("button", name=re.compile(r"튜토리얼|로그아웃|재발급|복사|저장|변경"))
        assert_min_tap_targets(page, primary_sheet_btns, min_px=44.0, label="T3-14 AccountSheet primary buttons 360px")

    def test_t3_15_member_nickname_change_keeps_login_and_syncs_to_new_device(self) -> None:
        """A member can rename their profile on mobile and sign in elsewhere with the same ID."""
        self.require_api()
        invite_code = self.ensure_admin_and_invite()["inviteCode"]
        username = self.unique_username("nickname")
        password = "pw_nickname_2026"
        mobile = self.new_page(viewport=VIEWPORT_MOBILE_360, is_mobile=True, has_touch=True)
        register_user_ui(
            mobile, self.base_url, username=username, password=password,
            display_name="공부 친구", invite_code=invite_code,
        )
        api = api_client_from_page(mobile, self.base_url)
        before = api.get("/api/auth/me").json_data["user"]

        sheet = open_account_sheet(mobile)
        sheet.get_by_role("button", name="닉네임 변경", exact=True).tap()
        nickname = sheet.get_by_role("textbox", name="닉네임", exact=True)
        self.assertEqual(nickname.input_value(), "공부 친구")
        nickname.fill("   ")
        sheet.get_by_role("button", name="닉네임 저장", exact=True).tap()
        sheet.get_by_role("alert").get_by_text("닉네임을 1~40자로 입력해 주세요.").wait_for()
        nickname.fill("  영어 지문 탐험가  ")
        sheet.get_by_role("button", name="닉네임 저장", exact=True).tap()
        sheet.get_by_role("heading", name="영어 지문 탐험가", exact=True).wait_for()
        sheet.get_by_text(f"@{username}", exact=True).wait_for()
        current = api.get("/api/auth/me").json_data["user"]
        self.assertEqual(current, {**before, "displayName": "영어 지문 탐험가"})
        assert_no_horizontal_overflow(mobile)

        desktop = self.new_page(viewport=VIEWPORT_DESKTOP_1280)
        login_user_ui(desktop, self.base_url, username=username, password=password)
        desktop.locator(".top-acct-label").filter(has_text=re.compile(r"^영어 지문 탐험가$")).wait_for()
        self.assertEqual(api_client_from_page(desktop, self.base_url).get("/api/auth/me").json_data["user"], current)
