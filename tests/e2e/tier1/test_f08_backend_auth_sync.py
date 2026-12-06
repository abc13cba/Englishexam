"""Tier 1 E2E Tests: F-08 (Full Backend + Cloudflare D1 + ~10-User Auth + 6-Pipeline FSRS Sync).

Covers 10 isolated happy-path tests:
- T1-F08-01..10 (F-08)
"""

from __future__ import annotations

import json
import re
from typing import Any

from tests.e2e import REPO_ROOT
from tests.e2e.conftest import E2ETestCase, requires_fresh_db
from tests.e2e.harness import ApiClient, ApiResponse


def _make_card(
    last_review: str,
    reps: int = 1,
    lapses: int = 0,
    due: str = "2026-12-10T00:00:00.000Z",
    state: int = 2,
) -> dict[str, Any]:
    return {
        "due": due,
        "stability": 4.5,
        "difficulty": 5.2,
        "elapsed_days": 1,
        "scheduled_days": 4,
        "learning_steps": 0,
        "reps": reps,
        "lapses": lapses,
        "state": state,
        "last_review": last_review,
    }


def _find_session_set_cookie(resp: ApiResponse) -> str | None:
    for header in resp.set_cookies:
        if header.strip().lower().startswith("readon_session="):
            return header
    return None


class TestTier1F08BackendAuthSync(E2ETestCase):
    """F-08: Worker REST API, D1 persistence, Auth, Admin, 6-Pipeline FSRS Sync & Supabase Cleanup."""

    @requires_fresh_db
    def test_t1_f08_01_health_endpoint_d1_status_and_has_admin_transition(self) -> None:
        """T1-F08-01: GET /api/health returns 200 JSON {ok:true, db:'ok', hasAdmin:false -> true}."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)
            client = self.new_api_client(srv.base_url)

            r1 = client.get("/api/health")
            self.assertEqual(r1.status, 200, f"GET /api/health expected 200, got {r1.status}: {r1.text[:300]}")
            self.assertTrue(
                r1.content_type.lower().startswith("application/json"),
                f"GET /api/health must return application/json, got {r1.content_type!r}",
            )
            self.assertIsInstance(r1.json_data, dict)
            self.assertIs(r1.json_data.get("ok"), True)
            self.assertEqual(r1.json_data.get("db"), "ok")
            self.assertIs(r1.json_data.get("hasAdmin"), False, f"Fresh D1 must report hasAdmin=false: {r1.json_data}")

            reg = client.post(
                "/api/auth/register",
                json_body={"username": "firstadmin", "displayName": "관리자", "password": "pass"},
            )
            self.assertEqual(reg.status, 201, f"First-user registration failed: {reg.status} {reg.text[:300]}")

            r2 = client.get("/api/health")
            self.assertEqual(r2.status, 200)
            self.assertIsInstance(r2.json_data, dict)
            self.assertIs(r2.json_data.get("ok"), True)
            self.assertEqual(r2.json_data.get("db"), "ok")
            self.assertIs(r2.json_data.get("hasAdmin"), True, f"After first signup hasAdmin must be true: {r2.json_data}")

    @requires_fresh_db
    def test_t1_f08_02_first_user_auto_admin_without_invite_code(self) -> None:
        """T1-F08-02: First user auto-becomes admin without inviteCode, normalized username, strict cookie attrs."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)
            client = self.new_api_client(srv.base_url)

            reg = client.post(
                "/api/auth/register",
                json_body={"username": "Leader01", "displayName": "방장", "password": "pass"},
            )
            self.assertEqual(reg.status, 201, f"Expected 201 on first-user register, got {reg.status}: {reg.text[:300]}")
            self.assertTrue(reg.content_type.lower().startswith("application/json"))
            body = reg.json_data
            self.assertIsInstance(body, dict)
            user = body.get("user")
            self.assertIsInstance(user, dict)
            self.assertEqual(user.get("role"), "admin", f"First registered user must get role='admin': {user}")
            self.assertEqual(user.get("username"), "leader01", f"Username must normalize to lowercase: {user}")
            self.assertEqual(user.get("displayName"), "방장")
            self.assertTrue(user.get("id"), "Registered user must have a non-empty id.")

            invite_code = body.get("inviteCode")
            self.assertIsInstance(invite_code, str, f"First admin register must return inviteCode: {body}")
            self.assertGreaterEqual(len(invite_code.strip()), 4, f"Returned inviteCode too short: {invite_code!r}")

            cookie_hdr = _find_session_set_cookie(reg)
            self.assertIsNotNone(cookie_hdr, f"Missing readon_session Set-Cookie header. Headers: {reg.set_cookies}")
            assert cookie_hdr is not None
            lower_hdr = cookie_hdr.lower()
            self.assertIn("httponly", lower_hdr, f"Session cookie must set HttpOnly: {cookie_hdr!r}")
            self.assertIn("samesite=lax", lower_hdr, f"Session cookie must set SameSite=Lax: {cookie_hdr!r}")
            self.assertIn("path=/", lower_hdr, f"Session cookie must set Path=/: {cookie_hdr!r}")
            self.assertIn("max-age=2592000", lower_hdr, f"Session cookie must set Max-Age=2592000: {cookie_hdr!r}")

    def test_t1_f08_03_subsequent_user_registers_with_invite_code_case_insensitive_trim(self) -> None:
        """T1-F08-03: Subsequent user registers as member using trimmed lowercase inviteCode."""
        admin = self.ensure_admin_and_invite()
        invite = admin.get("inviteCode")
        self.assertTrue(invite, f"Active inviteCode required to register member; admin info: {admin}")

        client = self.new_api_client()
        uname = self.unique_username("mem")
        reg = client.post(
            "/api/auth/register",
            json_body={
                "username": uname,
                "displayName": "스터디원",
                "password": "pass1234",
                "inviteCode": f"  {str(invite).lower()}  ",
            },
        )
        self.assertEqual(reg.status, 201, f"Member registration with valid inviteCode failed: {reg.status} {reg.text[:300]}")
        body = reg.json_data
        self.assertIsInstance(body, dict)
        user = body.get("user")
        self.assertIsInstance(user, dict)
        self.assertEqual(user.get("role"), "member", f"Subsequent user must get role='member': {user}")
        self.assertEqual(user.get("username"), uname.lower())
        self.assertTrue(client.get_cookie("readon_session"), "Member registration must set readon_session cookie.")

        me = client.get("/api/auth/me")
        self.assertEqual(me.status, 200, f"GET /api/auth/me with member cookie expected 200, got {me.status}: {me.text[:200]}")
        self.assertEqual(me.json_data["user"]["username"], uname.lower())

    def test_t1_f08_04_login_me_and_logout_lifecycle(self) -> None:
        """T1-F08-04: Login -> /api/auth/me -> Logout expires cookie & deletes D1 session (old cookie -> 401)."""
        admin = self.ensure_admin_and_invite()
        invite = admin["inviteCode"]
        uname = self.unique_username("life")
        pw = "secret42"

        reg_client = self.new_api_client()
        reg = reg_client.post(
            "/api/auth/register",
            json_body={"username": uname, "displayName": "라이프", "password": pw, "inviteCode": invite},
        )
        self.assertEqual(reg.status, 201, f"Setup register failed: {reg.status} {reg.text[:200]}")

        # Fresh client logs in
        client = self.new_api_client()
        login = client.post("/api/auth/login", json_body={"username": uname, "password": pw})
        self.assertEqual(login.status, 200, f"POST /api/auth/login failed: {login.status} {login.text[:200]}")
        self.assertEqual(login.json_data["user"]["username"], uname)
        session_token = client.get_cookie("readon_session")
        self.assertTrue(session_token, "POST /api/auth/login must issue readon_session cookie.")

        me = client.get("/api/auth/me")
        self.assertEqual(me.status, 200, f"GET /api/auth/me expected 200, got {me.status}: {me.text[:200]}")
        self.assertEqual(me.json_data["user"]["username"], uname)

        logout = client.post("/api/auth/logout")
        self.assertEqual(logout.status, 200, f"POST /api/auth/logout expected 200, got {logout.status}: {logout.text[:200]}")
        self.assertIs(logout.json_data.get("ok"), True)
        logout_cookie = _find_session_set_cookie(logout)
        self.assertIsNotNone(logout_cookie, f"Logout must send Set-Cookie expiring readon_session: {logout.set_cookies}")
        assert logout_cookie is not None
        self.assertRegex(
            logout_cookie.lower(),
            r"(max-age=0|expires=.*1970)",
            f"Logout Set-Cookie must expire cookie immediately: {logout_cookie!r}",
        )

        # Replay old cookie explicitly to prove D1 session row was deleted server-side
        replay = self.new_api_client()
        replay.set_raw_cookie(f"readon_session={session_token}")
        me_after = replay.get("/api/auth/me")
        self.assertEqual(
            me_after.status,
            401,
            f"Old session cookie must return 401 after logout, got {me_after.status}: {me_after.text[:200]}",
        )
        self.assertIsInstance(me_after.json_data, dict)
        self.assertIn("error", me_after.json_data)

    def test_t1_f08_05_change_password_updates_credentials(self) -> None:
        """T1-F08-05: POST /api/auth/change-password succeeds; old password -> 401, new password -> 200."""
        admin = self.ensure_admin_and_invite()
        uname = self.unique_username("pwch")
        old_pw = "oldpass1"
        new_pw = "newpass2"

        client = self.new_api_client()
        reg = client.post(
            "/api/auth/register",
            json_body={"username": uname, "password": old_pw, "inviteCode": admin["inviteCode"]},
        )
        self.assertEqual(reg.status, 201, f"Setup register failed: {reg.status} {reg.text[:200]}")

        chg = client.post(
            "/api/auth/change-password",
            json_body={"currentPassword": old_pw, "newPassword": new_pw},
        )
        self.assertEqual(chg.status, 200, f"POST /api/auth/change-password failed: {chg.status} {chg.text[:200]}")
        self.assertIs(chg.json_data.get("ok"), True)

        old_login = self.new_api_client().post("/api/auth/login", json_body={"username": uname, "password": old_pw})
        self.assertEqual(
            old_login.status,
            401,
            f"Login with old password after change-password must return 401, got {old_login.status}: {old_login.text[:200]}",
        )

        new_login = self.new_api_client().post("/api/auth/login", json_body={"username": uname, "password": new_pw})
        self.assertEqual(
            new_login.status,
            200,
            f"Login with new password must return 200, got {new_login.status}: {new_login.text[:200]}",
        )
        self.assertEqual(new_login.json_data["user"]["username"], uname)

    @requires_fresh_db
    def test_t1_f08_06_admin_users_list_and_invite_code_rotation(self) -> None:
        """T1-F08-06: Admin lists users + inviteCode, rotates random 8-char code, sets custom 'STUDY2026'."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)
            admin_client = self.new_api_client(srv.base_url)

            reg = admin_client.post(
                "/api/auth/register",
                json_body={"username": "rootadm", "displayName": "관리자", "password": "adminpass"},
            )
            self.assertEqual(reg.status, 201, f"Admin register failed: {reg.status} {reg.text[:200]}")

            listed = admin_client.get("/api/admin/users")
            self.assertEqual(listed.status, 200, f"GET /api/admin/users failed: {listed.status} {listed.text[:200]}")
            self.assertIsInstance(listed.json_data.get("users"), list)
            self.assertEqual(len(listed.json_data["users"]), 1)
            self.assertTrue(listed.json_data.get("inviteCode"), "GET /api/admin/users must include active inviteCode.")

            # Rotate without body -> clean 8-char code
            rot1 = admin_client.post("/api/admin/invite-code", json_body={})
            self.assertEqual(rot1.status, 200, f"POST /api/admin/invite-code {{}} failed: {rot1.status} {rot1.text[:200]}")
            gen_code = rot1.json_data.get("inviteCode")
            self.assertIsInstance(gen_code, str)
            self.assertRegex(
                gen_code,
                r"^[A-Za-z0-9]{8}$",
                f"Auto-generated invite code must be a clean 8-char alphanumeric string, got {gen_code!r}",
            )

            # Rotate with customCode
            rot2 = admin_client.post("/api/admin/invite-code", json_body={"customCode": "STUDY2026"})
            self.assertEqual(rot2.status, 200, f"Custom invite-code update failed: {rot2.status} {rot2.text[:200]}")
            self.assertEqual(rot2.json_data.get("inviteCode"), "STUDY2026")

            # Member registers with the newly set custom code
            mem_client = self.new_api_client(srv.base_url)
            mem_reg = mem_client.post(
                "/api/auth/register",
                json_body={
                    "username": "student01",
                    "displayName": "학생1",
                    "password": "pass",
                    "inviteCode": "STUDY2026",
                },
            )
            self.assertEqual(mem_reg.status, 201, f"Member signup with rotated STUDY2026 failed: {mem_reg.status} {mem_reg.text[:200]}")
            self.assertEqual(mem_reg.json_data["user"]["role"], "member")

            listed2 = admin_client.get("/api/admin/users")
            self.assertEqual(listed2.status, 200)
            self.assertEqual(len(listed2.json_data["users"]), 2)
            self.assertEqual(listed2.json_data["inviteCode"], "STUDY2026")

    @requires_fresh_db
    def test_t1_f08_07_admin_reset_password_and_disable_member(self) -> None:
        """T1-F08-07: Admin resets member password (revoking old sessions) and disables member (login -> 403)."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)
            admin_client = self.new_api_client(srv.base_url)

            adm_reg = admin_client.post(
                "/api/auth/register",
                json_body={"username": "admreset", "password": "admpass"},
            )
            self.assertEqual(adm_reg.status, 201, f"Admin register failed: {adm_reg.status} {adm_reg.text[:200]}")
            invite = adm_reg.json_data["inviteCode"]

            mem_client = self.new_api_client(srv.base_url)
            mem_reg = mem_client.post(
                "/api/auth/register",
                json_body={"username": "memtarget", "password": "origpass", "inviteCode": invite},
            )
            self.assertEqual(mem_reg.status, 201, f"Member register failed: {mem_reg.status} {mem_reg.text[:200]}")
            member_id = mem_reg.json_data["user"]["id"]

            # Confirm member session works prior to reset
            self.assertEqual(mem_client.get("/api/auth/me").status, 200)

            # Admin resets member password
            reset = admin_client.post(
                "/api/admin/reset-password",
                json_body={"userId": member_id, "newPassword": "reset9999"},
            )
            self.assertEqual(reset.status, 200, f"POST /api/admin/reset-password failed: {reset.status} {reset.text[:200]}")
            self.assertIs(reset.json_data.get("ok"), True)

            # Old member session MUST be revoked
            revoked_me = mem_client.get("/api/auth/me")
            self.assertEqual(
                revoked_me.status,
                401,
                f"Member's old session must be revoked (401) after admin password reset, got {revoked_me.status}.",
            )

            # Member logs in with reset password
            new_mem = self.new_api_client(srv.base_url)
            rel = new_mem.post("/api/auth/login", json_body={"username": "memtarget", "password": "reset9999"})
            self.assertEqual(rel.status, 200, f"Login with admin-reset password failed: {rel.status} {rel.text[:200]}")

            # Admin disables member
            dis = admin_client.patch(f"/api/admin/users/{member_id}", json_body={"disabled": True})
            self.assertEqual(dis.status, 200, f"PATCH /api/admin/users/:id failed: {dis.status} {dis.text[:200]}")
            self.assertIs(bool(dis.json_data.get("user", {}).get("disabled")), True)

            # Disabled member login MUST return 403
            blocked = self.new_api_client(srv.base_url).post(
                "/api/auth/login",
                json_body={"username": "memtarget", "password": "reset9999"},
            )
            self.assertEqual(
                blocked.status,
                403,
                f"Disabled member login must return 403, got {blocked.status}: {blocked.text[:200]}",
            )
            self.assertIn("error", blocked.json_data)

    def test_t1_f08_08_sync_round_trip_all_six_fsrs_pipelines_and_user_state(self) -> None:
        """T1-F08-08: PUT /api/sync & GET /api/sync round-trip all 6 FSRS pipelines + complete userState."""
        admin = self.ensure_admin_and_invite()
        client = self.new_api_client()
        uname = self.unique_username("sync6")
        reg = client.post(
            "/api/auth/register",
            json_body={"username": uname, "password": "syncpass", "inviteCode": admin["inviteCode"]},
        )
        self.assertEqual(reg.status, 201, f"Register failed: {reg.status} {reg.text[:200]}")

        ts = "2026-12-05T11:30:00.000Z"
        snapshot = {
            "updatedAt": ts,
            "userState": {
                "userGrade": 2,
                "tutorialSeenVersion": 1,
                "uiPrefs": {
                    "lastPassageId": "mock-2026-09-20",
                    "source": "모의고사",
                    "layout": "lr",
                    "grouping": "paired",
                    "recallStyle": "cloze",
                    "titleLang": "ko",
                    "showNumbers": True,
                    "showStudyExpressions": True,
                    "ttsRate": 1.0,
                },
                "customFocus": {
                    "recall-meaning": {
                        "mock-2026-09-20": [
                            {"id": "cm-1", "sentenceIndex": 0, "phrase": "feedback", "meaning": "피드백"}
                        ]
                    },
                    "recall-cloze": {
                        "mock-2026-09-20": [
                            {"id": "cc-1", "sentenceIndex": 1, "phrase": "critical", "meaning": "비판적인"}
                        ]
                    },
                },
                "trash": {
                    "recall-meaning": {"mock-2026-09-18": ["mock-2026-09-18:0:brochure"]},
                    "recall-cloze": {},
                },
                "dailyNew": {
                    "recall-meaning": {"2026-12-05": 6},
                    "recall-cloze": {"2026-12-05": 3},
                },
                "dailyActivity": {"2026-12-05": 12},
                "seenTitleIds": ["mock-2026-09-18:en:1", "mock-2026-09-18:ko:1"],
            },
            "fsrsStates": [
                {
                    "pipeline": "recall-meaning",
                    "scopeId": "mock-2026-09-20",
                    "updatedAt": ts,
                    "cards": {"mock-2026-09-20:0:feedback": _make_card(ts, reps=2)},
                },
                {
                    "pipeline": "recall-cloze",
                    "scopeId": "mock-2026-09-20",
                    "updatedAt": ts,
                    "cards": {"mock-2026-09-20:1:critical": _make_card(ts, reps=1)},
                },
                {
                    "pipeline": "title-en",
                    "scopeId": "global",
                    "updatedAt": ts,
                    "cards": {"mock-2026-09-18": _make_card(ts, reps=3)},
                },
                {
                    "pipeline": "title-ko",
                    "scopeId": "global",
                    "updatedAt": ts,
                    "cards": {"mock-2026-09-18": _make_card(ts, reps=1)},
                },
                {
                    "pipeline": "vocab-transform",
                    "scopeId": "global",
                    "updatedAt": ts,
                    "cards": {"mock-2026-09-18": _make_card(ts, reps=2)},
                },
                {
                    "pipeline": "arrange",
                    "scopeId": "global",
                    "updatedAt": ts,
                    "cards": {"tb-neungyul-2-l2::0": _make_card(ts, reps=4)},
                },
            ],
        }

        put_resp = client.put("/api/sync", json_body=snapshot)
        self.assertEqual(put_resp.status, 200, f"PUT /api/sync failed: {put_resp.status} {put_resp.text[:400]}")
        self.assertIn("merged", put_resp.json_data)
        self.assertTrue(put_resp.json_data.get("syncedAt"), "PUT /api/sync response must include syncedAt.")

        get_resp = client.get("/api/sync")
        self.assertEqual(get_resp.status, 200, f"GET /api/sync failed: {get_resp.status} {get_resp.text[:400]}")
        got = get_resp.json_data
        self.assertIsInstance(got, dict)

        us = got.get("userState", {})
        self.assertEqual(us.get("userGrade"), 2)
        self.assertEqual(us.get("tutorialSeenVersion"), 1)
        self.assertEqual(us.get("uiPrefs", {}).get("lastPassageId"), "mock-2026-09-20")
        self.assertEqual(us.get("uiPrefs", {}).get("titleLang"), "ko")
        self.assertIs(us.get("uiPrefs", {}).get("showStudyExpressions"), True)
        self.assertEqual(us.get("dailyActivity", {}).get("2026-12-05"), 12)
        self.assertEqual(us.get("dailyNew", {}).get("recall-meaning", {}).get("2026-12-05"), 6)
        self.assertEqual(
            set(us.get("seenTitleIds", [])),
            {"mock-2026-09-18:en:1", "mock-2026-09-18:ko:1"},
        )
        self.assertEqual(
            us.get("trash", {}).get("recall-meaning", {}).get("mock-2026-09-18"),
            ["mock-2026-09-18:0:brochure"],
        )
        self.assertEqual(
            len(us.get("customFocus", {}).get("recall-meaning", {}).get("mock-2026-09-20", [])),
            1,
        )

        # Verify all 6 FSRS pipelines round-tripped intact
        by_key = {(s["pipeline"], s["scopeId"]): s for s in got.get("fsrsStates", [])}
        expected_pipelines = [
            ("recall-meaning", "mock-2026-09-20", "mock-2026-09-20:0:feedback", 2),
            ("recall-cloze", "mock-2026-09-20", "mock-2026-09-20:1:critical", 1),
            ("title-en", "global", "mock-2026-09-18", 3),
            ("title-ko", "global", "mock-2026-09-18", 1),
            ("vocab-transform", "global", "mock-2026-09-18", 2),
            ("arrange", "global", "tb-neungyul-2-l2::0", 4),
        ]
        for pipeline, scope_id, card_id, expected_reps in expected_pipelines:
            self.assertIn((pipeline, scope_id), by_key, f"Missing pipeline ({pipeline}, {scope_id}) in GET /api/sync.")
            card = by_key[(pipeline, scope_id)]["cards"].get(card_id)
            self.assertIsNotNone(card, f"Missing card {card_id} in pipeline {pipeline}.")
            self.assertEqual(card["reps"], expected_reps)

    def test_t1_f08_09_sync_deterministic_per_card_fsrs_merge(self) -> None:
        """T1-F08-09: Server merges per-card FSRS by newer last_review, Math.max counters, and array unions."""
        admin = self.ensure_admin_and_invite()
        client = self.new_api_client()
        uname = self.unique_username("mrg")
        reg = client.post(
            "/api/auth/register",
            json_body={"username": uname, "password": "mergepass", "inviteCode": admin["inviteCode"]},
        )
        self.assertEqual(reg.status, 201, f"Register failed: {reg.status} {reg.text[:200]}")

        t1 = "2026-12-05T10:00:00.000Z"
        t2 = "2026-12-05T12:00:00.000Z"

        snap1 = {
            "updatedAt": t1,
            "userState": {
                "userGrade": 3,
                "tutorialSeenVersion": 1,
                "uiPrefs": {"layout": "lr"},
                "customFocus": {
                    "recall-meaning": {
                        "mock-2026-09-18": [
                            {"id": "cf-1", "sentenceIndex": 0, "phrase": "brochure", "meaning": "책자"}
                        ]
                    },
                    "recall-cloze": {},
                },
                "trash": {"recall-meaning": {}, "recall-cloze": {}},
                "dailyNew": {
                    "recall-meaning": {"2026-12-05": 4},
                    "recall-cloze": {"2026-12-05": 2},
                },
                "dailyActivity": {"2026-12-05": 5, "2026-12-04": 3},
                "seenTitleIds": ["mock-2026-09-18:en:1"],
            },
            "fsrsStates": [
                {
                    "pipeline": "recall-meaning",
                    "scopeId": "mock-2026-09-18",
                    "updatedAt": t1,
                    "cards": {
                        "card-shared": _make_card(t1, reps=1, lapses=0),
                        "card-dev1-only": _make_card(t1, reps=2, lapses=0),
                    },
                }
            ],
        }
        r1 = client.put("/api/sync", json_body=snap1)
        self.assertEqual(r1.status, 200, f"First PUT /api/sync failed: {r1.status} {r1.text[:300]}")

        snap2 = {
            "updatedAt": t2,
            "userState": {
                "userGrade": 2,
                "tutorialSeenVersion": 1,
                "uiPrefs": {"layout": "lr"},
                "customFocus": {
                    "recall-meaning": {
                        "mock-2026-09-18": [
                            {"id": "cf-2", "sentenceIndex": 1, "phrase": "inquiry", "meaning": "문의"}
                        ]
                    },
                    "recall-cloze": {},
                },
                "trash": {"recall-meaning": {}, "recall-cloze": {}},
                "dailyNew": {
                    "recall-meaning": {"2026-12-05": 1},
                    "recall-cloze": {"2026-12-05": 6},
                },
                "dailyActivity": {"2026-12-05": 2, "2026-12-06": 7},
                "seenTitleIds": ["mock-2026-09-18:en:2"],
            },
            "fsrsStates": [
                {
                    "pipeline": "recall-meaning",
                    "scopeId": "mock-2026-09-18",
                    "updatedAt": t2,
                    "cards": {
                        "card-shared": _make_card(t2, reps=3, lapses=0),
                        "card-dev2-only": _make_card(t2, reps=1, lapses=0),
                    },
                }
            ],
        }
        r2 = client.put("/api/sync", json_body=snap2)
        self.assertEqual(r2.status, 200, f"Second PUT /api/sync failed: {r2.status} {r2.text[:300]}")

        merged = r2.json_data["merged"]
        us = merged["userState"]
        self.assertEqual(us["dailyActivity"]["2026-12-05"], 5, "dailyActivity must take Math.max(5, 2) = 5.")
        self.assertEqual(us["dailyActivity"]["2026-12-04"], 3, "Earlier date key must be preserved.")
        self.assertEqual(us["dailyActivity"]["2026-12-06"], 7, "New date key must be added.")
        self.assertEqual(us["dailyNew"]["recall-meaning"]["2026-12-05"], 4, "dailyNew must take Math.max(4, 1) = 4.")
        self.assertEqual(us["dailyNew"]["recall-cloze"]["2026-12-05"], 6, "dailyNew must take Math.max(2, 6) = 6.")

        cf_ids = {item["id"] for item in us["customFocus"]["recall-meaning"]["mock-2026-09-18"]}
        self.assertEqual(cf_ids, {"cf-1", "cf-2"}, f"customFocus must union entries from both syncs, got {cf_ids}.")
        self.assertEqual(
            set(us["seenTitleIds"]),
            {"mock-2026-09-18:en:1", "mock-2026-09-18:en:2"},
            f"seenTitleIds must be unioned: {us['seenTitleIds']}",
        )

        states = {(s["pipeline"], s["scopeId"]): s["cards"] for s in merged["fsrsStates"]}
        cards = states[("recall-meaning", "mock-2026-09-18")]
        self.assertIn("card-shared", cards)
        self.assertIn("card-dev1-only", cards, "Device 1 exclusive card must be preserved during merge.")
        self.assertIn("card-dev2-only", cards, "Device 2 exclusive card must be preserved during merge.")
        self.assertEqual(cards["card-shared"]["last_review"], t2, "Newer last_review (t2) must win.")
        self.assertEqual(cards["card-shared"]["reps"], 3)

    def test_t1_f08_10_zero_legacy_supabase_references(self) -> None:
        """T1-F08-10: Zero @supabase/supabase-js in package.json and zero supabase references in src/ and README.md."""
        pkg_text = (REPO_ROOT / "package.json").read_text(encoding="utf-8")
        pkg = json.loads(pkg_text)
        deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
        self.assertNotIn(
            "@supabase/supabase-js",
            deps,
            "Legacy '@supabase/supabase-js' dependency must be removed from package.json (F-08 cleanup).",
        )
        self.assertNotRegex(
            pkg_text,
            re.compile(r"supabase", re.I),
            "package.json must not contain any legacy Supabase references.",
        )

        src_hits: list[str] = []
        for path in sorted((REPO_ROOT / "src").rglob("*")):
            if not path.is_file():
                continue
            if path.suffix not in {".ts", ".tsx", ".js", ".jsx", ".css", ".d.ts"}:
                continue
            rel = path.relative_to(REPO_ROOT).as_posix()
            if "supabase" in rel.lower():
                src_hits.append(f"file:{rel}")
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
            if re.search(r"supabase", text, re.I):
                src_hits.append(rel)

        self.assertEqual(
            src_hits,
            [],
            f"Legacy Supabase files/references remain in src/ (must be 0): {src_hits}",
        )

        readme_text = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
        self.assertNotRegex(
            readme_text,
            re.compile(r"supabase", re.I),
            "README.md must not retain legacy Supabase setup instructions.",
        )
