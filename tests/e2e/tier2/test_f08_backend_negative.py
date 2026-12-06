"""Tier 2 E2E Boundary, Corner & Negative Tests — Feature F-08 Backend API (10 tests).

Covers:
- T2-F08-01: Register rejects missing or wrong inviteCode once admin exists
- T2-F08-02: Register validates username length (1 / 21), illegal chars, and duplicate lowercase collision
- T2-F08-03: Register & change-password reject password < 4 chars
- T2-F08-04: Login rate limit triggers 429 after 10 failures per (ip, username) without locking other users
- T2-F08-05: Non-admin member receives 403 on all 4 admin endpoints
- T2-F08-06: Unauthenticated and forged cookies receive 401 on all protected routes
- T2-F08-07: Disabled user blocked on login, /api/auth/me, and /api/sync
- T2-F08-08: 30-user soft cap rejects 31st registration (isolated ephemeral D1 + @requires_fresh_db)
- T2-F08-09: Deterministic FSRS merge tie-breaks (last_review -> reps -> lapses) & monotonic Math.max
- T2-F08-10: Malformed JSON & invalid sync payloads return 400 (never 500)
"""

from __future__ import annotations

import uuid
from typing import Any

from tests.e2e.conftest import E2ETestCase, requires_fresh_db
from tests.e2e.harness import ApiClient, ApiResponse


def _make_fsrs_card(
    *,
    last_review: str,
    reps: int,
    lapses: int,
    stability: float,
    due: str = "2026-10-10T00:00:00.000Z",
) -> dict[str, Any]:
    return {
        "due": due,
        "stability": stability,
        "difficulty": 5.0,
        "elapsed_days": 1,
        "scheduled_days": 3,
        "learning_steps": 0,
        "reps": reps,
        "lapses": lapses,
        "state": 2,
        "last_review": last_review,
    }


def _make_sync_snapshot(
    *,
    updated_at: str,
    cards: dict[str, Any],
    daily_activity: dict[str, int],
    daily_new_meaning: dict[str, int] | None = None,
    seen_title_ids: list[str] | None = None,
    user_grade: int = 3,
    tutorial_seen_version: int = 1,
) -> dict[str, Any]:
    return {
        "updatedAt": updated_at,
        "userState": {
            "userGrade": user_grade,
            "tutorialSeenVersion": tutorial_seen_version,
            "uiPrefs": {
                "lastPassageId": "mock-2026-09-18",
                "source": "모의고사",
                "layout": "lr",
                "grouping": "paired",
                "recallStyle": "meaning",
                "titleLang": "en",
                "showNumbers": True,
                "ttsRate": 1.0,
            },
            "customFocus": {"recall-meaning": {}, "recall-cloze": {}},
            "trash": {"recall-meaning": {}, "recall-cloze": {}},
            "dailyNew": {
                "recall-meaning": daily_new_meaning or {},
                "recall-cloze": {},
            },
            "dailyActivity": daily_activity,
            "seenTitleIds": seen_title_ids or [],
        },
        "fsrsStates": [
            {
                "pipeline": "recall-meaning",
                "scopeId": "mock-2026-09-18",
                "updatedAt": updated_at,
                "cards": cards,
            }
        ],
    }


class TestT2F08BackendNegative(E2ETestCase):
    """T2-F08-01..10: Negative, boundary, security, rate-limit, cap, and merge-tie-break API tests."""

    def _assert_error_envelope(
        self,
        resp: ApiResponse,
        expected_statuses: tuple[int, ...],
        context: str,
    ) -> None:
        self.assertIn(
            resp.status,
            expected_statuses,
            f"[{context}] Expected HTTP {expected_statuses}, got {resp.status} "
            f"(ct={resp.content_type!r}): {resp.text[:300]}",
        )
        self.assertIn(
            "application/json",
            resp.content_type.lower(),
            f"[{context}] Expected JSON Content-Type, got {resp.content_type!r}",
        )
        self.assertIsInstance(
            resp.json_data,
            dict,
            f"[{context}] Expected JSON object body, got: {resp.text[:300]}",
        )
        err = resp.json_data.get("error")
        self.assertIsInstance(
            err,
            dict,
            f"[{context}] Expected structured {{error: {{code, message}}}} envelope, got: {resp.json_data!r}",
        )
        self.assertTrue(
            isinstance(err.get("code"), str) and len(err["code"].strip()) > 0,
            f"[{context}] Missing error.code in {resp.json_data!r}",
        )
        self.assertTrue(
            isinstance(err.get("message"), str) and len(err["message"].strip()) > 0,
            f"[{context}] Missing error.message in {resp.json_data!r}",
        )

    def _register_member(
        self,
        invite_code: str,
        *,
        prefix: str = "mem",
        password: str = "pass1234",
        base_url: str | None = None,
    ) -> tuple[ApiClient, str, dict[str, Any]]:
        username = self.unique_username(prefix)
        client = self.new_api_client(base_url=base_url)
        resp = client.post(
            "/api/auth/register",
            json_body={
                "username": username,
                "displayName": f"User {username}",
                "password": password,
                "inviteCode": invite_code,
            },
        )
        self.assertEqual(
            resp.status,
            201,
            f"Helper member registration failed for {username!r}: HTTP {resp.status} {resp.text[:300]}",
        )
        self.assertIsInstance(resp.json_data, dict)
        user = resp.json_data.get("user")
        self.assertIsInstance(user, dict)
        return client, username, user

    def test_t2_f08_01_register_rejects_missing_or_wrong_invite_code(self) -> None:
        """T2-F08-01: Once admin exists, register rejects missing, empty, or wrong inviteCode with 400/403."""
        self.require_api()
        self.ensure_admin_and_invite()

        # 1) Omitted inviteCode
        c1 = self.new_api_client()
        r1 = c1.post(
            "/api/auth/register",
            json_body={"username": self.unique_username("noinv"), "password": "pass1234"},
        )
        self._assert_error_envelope(r1, (400, 403), "register missing inviteCode")
        self.assertEqual(c1.get("/api/auth/me").status, 401)

        # 2) Blank inviteCode
        c2 = self.new_api_client()
        r2 = c2.post(
            "/api/auth/register",
            json_body={"username": self.unique_username("empinv"), "password": "pass1234", "inviteCode": "   "},
        )
        self._assert_error_envelope(r2, (400, 403), "register empty inviteCode")
        self.assertEqual(c2.get("/api/auth/me").status, 401)

        # 3) Wrong inviteCode
        c3 = self.new_api_client()
        r3 = c3.post(
            "/api/auth/register",
            json_body={
                "username": self.unique_username("badinv"),
                "password": "pass1234",
                "inviteCode": "WRONG-INVITE-9999",
            },
        )
        self._assert_error_envelope(r3, (400, 403), "register wrong inviteCode")
        self.assertEqual(c3.get("/api/auth/me").status, 401)

    def test_t2_f08_02_register_validates_username_constraints_and_duplicate_case_collision(self) -> None:
        """T2-F08-02: Username length (1 / 21), illegal chars -> 400; mixed-case duplicate -> 409."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite, "Invite code required for member registration checks.")

        invalid_usernames = [
            ("1-char", "a"),
            ("21-char", "a" * 21),
            ("space+bang", "bad name!"),
            ("at-symbol", "user@host"),
        ]
        for label, bad_name in invalid_usernames:
            client = self.new_api_client()
            resp = client.post(
                "/api/auth/register",
                json_body={"username": bad_name, "password": "pass1234", "inviteCode": invite},
            )
            self._assert_error_envelope(resp, (400,), f"invalid username ({label}: {bad_name!r})")

        # Mixed-case registration normalized lowercase, followed by lowercase duplicate -> 409
        suffix = uuid.uuid4().hex[:6]
        mixed_name = f"Alice_{suffix}"
        c_first = self.new_api_client()
        r_first = c_first.post(
            "/api/auth/register",
            json_body={"username": mixed_name, "password": "pass1234", "inviteCode": invite},
        )
        self.assertEqual(r_first.status, 201, f"First registration failed: {r_first.text[:300]}")
        self.assertEqual(r_first.json_data["user"]["username"], mixed_name.lower())

        c_dup = self.new_api_client()
        r_dup = c_dup.post(
            "/api/auth/register",
            json_body={"username": mixed_name.lower(), "password": "pass1234", "inviteCode": invite},
        )
        self._assert_error_envelope(r_dup, (409,), "duplicate lowercase username collision")

    def test_t2_f08_03_reject_short_password_under_4_chars(self) -> None:
        """T2-F08-03: Password < 4 chars returns 400 on both /api/auth/register and /api/auth/change-password."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite)

        for short_pw in ("", "1", "123"):
            c = self.new_api_client()
            r = c.post(
                "/api/auth/register",
                json_body={
                    "username": self.unique_username("spw"),
                    "password": short_pw,
                    "inviteCode": invite,
                },
            )
            self._assert_error_envelope(r, (400,), f"register short password len={len(short_pw)}")

        member_client, member_user, _ = self._register_member(invite, prefix="cpw", password="valid123")
        r_chg = member_client.post(
            "/api/auth/change-password",
            json_body={"currentPassword": "valid123", "newPassword": "123"},
        )
        self._assert_error_envelope(r_chg, (400,), "change-password short newPassword")

        # Verify wrong currentPassword is also rejected
        r_wrong = member_client.post(
            "/api/auth/change-password",
            json_body={"currentPassword": "wrongpw", "newPassword": "newvalid99"},
        )
        self._assert_error_envelope(r_wrong, (400, 401), "change-password wrong currentPassword")

        # Original password still works
        verify_client = self.new_api_client()
        r_login = verify_client.post(
            "/api/auth/login",
            json_body={"username": member_user, "password": "valid123"},
        )
        self.assertEqual(r_login.status, 200, f"Original password should remain valid: {r_login.text[:250]}")

    def test_t2_f08_04_login_rate_limit_429_after_10_failures(self) -> None:
        """T2-F08-04: 10 failed logins -> 401; 11th returns 429 (even w/ valid pw), while distinct username still gets 200."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite)

        _, victim_user, _ = self._register_member(invite, prefix="rl", password="correct_pw1")
        _, bystander_user, _ = self._register_member(invite, prefix="ok", password="correct_pw2")

        attacker = self.new_api_client()
        for attempt in range(1, 11):
            r = attacker.post(
                "/api/auth/login",
                json_body={"username": victim_user, "password": f"wrong_{attempt}"},
            )
            self._assert_error_envelope(r, (401,), f"failed login attempt #{attempt}/10 for {victim_user}")

        # 11th attempt must return 429 even when providing the correct password
        r_11 = attacker.post(
            "/api/auth/login",
            json_body={"username": victim_user, "password": "correct_pw1"},
        )
        self._assert_error_envelope(r_11, (429,), f"11th login attempt rate-limit 429 for {victim_user}")

        # Verify (ip, username) scoping: a different username from the same IP still succeeds with 200
        bystander_client = self.new_api_client()
        r_bystander = bystander_client.post(
            "/api/auth/login",
            json_body={"username": bystander_user, "password": "correct_pw2"},
        )
        self.assertEqual(
            r_bystander.status,
            200,
            f"Rate limit must be scoped to (ip, username); distinct user {bystander_user!r} should login 200, "
            f"got {r_bystander.status}: {r_bystander.text[:250]}",
        )
        self.assertEqual(r_bystander.json_data["user"]["username"], bystander_user)

    def test_t2_f08_05_non_admin_member_gets_403_on_all_4_admin_endpoints(self) -> None:
        """T2-F08-05: Non-admin member receives 403 on GET users, POST invite-code, POST reset-password, PATCH user."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite)

        member_client, _, member_user = self._register_member(invite, prefix="nonadm")
        self.assertEqual(member_user["role"], "member")
        member_id = member_user["id"]

        r1 = member_client.get("/api/admin/users")
        self._assert_error_envelope(r1, (403,), "member GET /api/admin/users")

        r2 = member_client.post("/api/admin/invite-code", json_body={"customCode": "HACK2026"})
        self._assert_error_envelope(r2, (403,), "member POST /api/admin/invite-code")

        r3 = member_client.post(
            "/api/admin/reset-password",
            json_body={"userId": member_id, "newPassword": "newpass123"},
        )
        self._assert_error_envelope(r3, (403,), "member POST /api/admin/reset-password")

        r4 = member_client.patch(
            f"/api/admin/users/{member_id}",
            json_body={"disabled": True},
        )
        self._assert_error_envelope(r4, (403,), "member PATCH /api/admin/users/:id")

    def test_t2_f08_06_unauthenticated_and_forged_cookie_get_401(self) -> None:
        """T2-F08-06: No cookie or forged readon_session cookie gets 401 on all protected endpoints."""
        self.require_api()

        for mode, raw_cookie in (
            ("no-cookie", None),
            ("forged-cookie", "readon_session=forged_invalid_token_0123456789abcdef"),
        ):
            client = self.new_api_client()
            if raw_cookie is not None:
                client.set_raw_cookie(raw_cookie)

            checks = [
                ("GET /api/auth/me", client.get("/api/auth/me")),
                (
                    "POST /api/auth/change-password",
                    client.post(
                        "/api/auth/change-password",
                        json_body={"currentPassword": "aaaa", "newPassword": "bbbb"},
                    ),
                ),
                ("GET /api/sync", client.get("/api/sync")),
                (
                    "PUT /api/sync",
                    client.put(
                        "/api/sync",
                        json_body=_make_sync_snapshot(
                            updated_at="2026-10-01T00:00:00.000Z",
                            cards={},
                            daily_activity={},
                        ),
                    ),
                ),
                ("GET /api/admin/users", client.get("/api/admin/users")),
            ]
            for route_label, resp in checks:
                self._assert_error_envelope(resp, (401,), f"{mode} {route_label}")

    def test_t2_f08_07_disabled_user_blocked_on_login_me_and_sync(self) -> None:
        """T2-F08-07: Disabled member account is blocked on /api/auth/me, /api/sync, and fresh login (403)."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        admin_username = admin_info["username"]
        admin_password = admin_info["password"]
        self.assertTrue(
            invite and admin_username and admin_password,
            "Admin credentials + invite code required to test member disabling without disabling shared admin.",
        )

        # Log in as admin (shared tier admin remains enabled throughout!)
        admin_client = self.new_api_client()
        r_adm_login = admin_client.post(
            "/api/auth/login",
            json_body={"username": admin_username, "password": admin_password},
        )
        self.assertEqual(r_adm_login.status, 200, f"Admin login failed: {r_adm_login.text[:250]}")

        # Create a dedicated throwaway member and confirm their session works before disabling
        member_client, member_username, member_user = self._register_member(
            invite, prefix="dis", password="memberpw1"
        )
        member_id = member_user["id"]
        self.assertEqual(member_client.get("/api/auth/me").status, 200)
        self.assertEqual(member_client.get("/api/sync").status, 200)

        # Admin disables the throwaway member
        r_dis = admin_client.patch(f"/api/admin/users/{member_id}", json_body={"disabled": True})
        self.assertEqual(r_dis.status, 200, f"Admin disable failed: {r_dis.text[:300]}")
        self.assertTrue(
            bool(r_dis.json_data.get("user", {}).get("disabled")),
            f"Expected user.disabled=true in response, got: {r_dis.json_data!r}",
        )

        # Existing member cookie is now blocked on /api/auth/me and /api/sync
        self._assert_error_envelope(member_client.get("/api/auth/me"), (401, 403), "disabled user GET /api/auth/me")
        self._assert_error_envelope(member_client.get("/api/sync"), (401, 403), "disabled user GET /api/sync")
        self._assert_error_envelope(
            member_client.put(
                "/api/sync",
                json_body=_make_sync_snapshot(
                    updated_at="2026-10-01T00:00:00.000Z",
                    cards={},
                    daily_activity={"2026-10-01": 1},
                ),
            ),
            (401, 403),
            "disabled user PUT /api/sync",
        )

        # Fresh login attempt by disabled member must return 403
        fresh_client = self.new_api_client()
        r_login = fresh_client.post(
            "/api/auth/login",
            json_body={"username": member_username, "password": "memberpw1"},
        )
        self._assert_error_envelope(r_login, (403,), "disabled user POST /api/auth/login")

    @requires_fresh_db
    def test_t2_f08_08_soft_cap_30_users_rejects_31st(self) -> None:
        """T2-F08-08: Fresh D1 accepts 30 total registrations (1 admin + 29 members) and rejects the 31st."""
        with self.ephemeral_server() as srv:
            self.require_api(srv)

            # User #1: auto-admin (no invite code)
            admin_client = self.new_api_client(base_url=srv.base_url)
            r_adm = admin_client.post(
                "/api/auth/register",
                json_body={
                    "username": "cap_admin",
                    "displayName": "Cap Admin",
                    "password": "pass1234",
                },
            )
            self.assertEqual(r_adm.status, 201, f"User #1 admin signup failed: {r_adm.text[:300]}")
            invite = r_adm.json_data.get("inviteCode")
            if not invite:
                u_resp = admin_client.get("/api/admin/users")
                self.assertEqual(u_resp.status, 200)
                invite = u_resp.json_data.get("inviteCode")
            self.assertTrue(invite, "Expected non-empty inviteCode after first admin registration.")

            # Users #2..#30 (29 members)
            for idx in range(2, 31):
                c = self.new_api_client(base_url=srv.base_url)
                r = c.post(
                    "/api/auth/register",
                    json_body={
                        "username": f"cap_user_{idx:02d}",
                        "password": "pass1234",
                        "inviteCode": invite,
                    },
                )
                self.assertEqual(
                    r.status,
                    201,
                    f"Registration #{idx}/30 should succeed with 201, got {r.status}: {r.text[:250]}",
                )

            # User #31 must be rejected by 30-user soft cap
            c_31 = self.new_api_client(base_url=srv.base_url)
            r_31 = c_31.post(
                "/api/auth/register",
                json_body={
                    "username": "cap_user_31",
                    "password": "pass1234",
                    "inviteCode": invite,
                },
            )
            self._assert_error_envelope(r_31, (403, 409, 429), "31st user registration rejected by 30-user soft cap")

    def test_t2_f08_09_fsrs_merge_tie_breaks_and_monotonic_max(self) -> None:
        """T2-F08-09: Equal last_review breaks ties by reps then lapses; dailyActivity/dailyNew obey monotonic Math.max."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite)

        client, _, _ = self._register_member(invite, prefix="merge")
        t_same = "2026-10-01T10:00:00.000Z"

        # Seed #1: Card A (reps=3, lapses=0, stability=5.0), Card B (reps=4, lapses=1, stability=6.0), activity=7, dailyNew=10
        snap1 = _make_sync_snapshot(
            updated_at="2026-10-01T10:05:00.000Z",
            cards={
                "mock-2026-09-18:0:cardA": _make_fsrs_card(last_review=t_same, reps=3, lapses=0, stability=5.0),
                "mock-2026-09-18:1:cardB": _make_fsrs_card(last_review=t_same, reps=4, lapses=1, stability=6.0),
            },
            daily_activity={"2026-10-01": 7},
            daily_new_meaning={"2026-10-01": 10},
        )
        r1 = client.put("/api/sync", json_body=snap1)
        self.assertEqual(r1.status, 200, f"Initial PUT /api/sync failed: {r1.text[:300]}")

        # Seed #2: Same last_review -> Card A higher reps=5 (should win), Card B same reps=4 & higher lapses=2 (should win),
        # LOWER dailyActivity=2 (server 7 must win), LOWER dailyNew=3 (server 10 must win).
        snap2 = _make_sync_snapshot(
            updated_at="2026-10-01T10:06:00.000Z",
            cards={
                "mock-2026-09-18:0:cardA": _make_fsrs_card(last_review=t_same, reps=5, lapses=0, stability=9.5),
                "mock-2026-09-18:1:cardB": _make_fsrs_card(last_review=t_same, reps=4, lapses=2, stability=2.5),
            },
            daily_activity={"2026-10-01": 2},
            daily_new_meaning={"2026-10-01": 3},
        )
        r2 = client.put("/api/sync", json_body=snap2)
        self.assertEqual(r2.status, 200, f"Second PUT /api/sync failed: {r2.text[:300]}")

        # Seed #3: Reverse tie-break test — send LOWER reps=2 for Card A and LOWER lapses=0 for Card B at same last_review
        snap3 = _make_sync_snapshot(
            updated_at="2026-10-01T10:07:00.000Z",
            cards={
                "mock-2026-09-18:0:cardA": _make_fsrs_card(last_review=t_same, reps=2, lapses=0, stability=1.0),
                "mock-2026-09-18:1:cardB": _make_fsrs_card(last_review=t_same, reps=4, lapses=0, stability=1.0),
            },
            daily_activity={"2026-10-01": 1},
            daily_new_meaning={"2026-10-01": 1},
        )
        r3 = client.put("/api/sync", json_body=snap3)
        self.assertEqual(r3.status, 200, f"Third PUT /api/sync failed: {r3.text[:300]}")

        # Verify authoritative GET /api/sync state
        r_get = client.get("/api/sync")
        self.assertEqual(r_get.status, 200, f"GET /api/sync failed: {r_get.text[:300]}")
        final_snap = r_get.json_data
        self.assertEqual(
            final_snap["userState"]["dailyActivity"].get("2026-10-01"),
            7,
            f"Monotonic Math.max violated for dailyActivity: {final_snap['userState']['dailyActivity']}",
        )
        self.assertEqual(
            final_snap["userState"]["dailyNew"]["recall-meaning"].get("2026-10-01"),
            10,
            f"Monotonic Math.max violated for dailyNew: {final_snap['userState']['dailyNew']}",
        )

        fsrs_states = final_snap.get("fsrsStates", [])
        matching = [
            s for s in fsrs_states if s.get("pipeline") == "recall-meaning" and s.get("scopeId") == "mock-2026-09-18"
        ]
        self.assertEqual(len(matching), 1, f"Expected 1 recall-meaning scope state, got: {fsrs_states}")
        cards = matching[0]["cards"]
        self.assertEqual(cards["mock-2026-09-18:0:cardA"]["reps"], 5, "Higher reps must win on equal last_review.")
        self.assertAlmostEqual(cards["mock-2026-09-18:0:cardA"]["stability"], 9.5, places=3)
        self.assertEqual(cards["mock-2026-09-18:1:cardB"]["lapses"], 2, "Higher lapses must win on equal last_review & reps.")
        self.assertAlmostEqual(cards["mock-2026-09-18:1:cardB"]["stability"], 2.5, places=3)

    def test_t2_f08_10_malformed_json_and_invalid_sync_payload_return_400(self) -> None:
        """T2-F08-10: Malformed JSON and missing-field payloads return structured 400 (never 500)."""
        self.require_api()
        admin_info = self.ensure_admin_and_invite()
        invite = admin_info["inviteCode"]
        self.assertTrue(invite)

        member_client, _, _ = self._register_member(invite, prefix="mal")
        json_hdr = {"Content-Type": "application/json; charset=utf-8"}

        # Malformed JSON strings
        self._assert_error_envelope(
            self.new_api_client().post("/api/auth/register", raw_body="{not-valid-json", headers=json_hdr),
            (400,),
            "malformed JSON POST /api/auth/register",
        )
        self._assert_error_envelope(
            self.new_api_client().post("/api/auth/login", raw_body="[{broken", headers=json_hdr),
            (400,),
            "malformed JSON POST /api/auth/login",
        )
        self._assert_error_envelope(
            member_client.put("/api/sync", raw_body="{broken_sync_json", headers=json_hdr),
            (400,),
            "malformed JSON PUT /api/sync",
        )

        # Missing required fields
        self._assert_error_envelope(
            self.new_api_client().post("/api/auth/register", json_body={}),
            (400,),
            "empty object POST /api/auth/register",
        )
        self._assert_error_envelope(
            self.new_api_client().post("/api/auth/login", json_body={}),
            (400,),
            "empty object POST /api/auth/login",
        )
        self._assert_error_envelope(
            member_client.put("/api/sync", json_body={"invalidPayload": True}),
            (400,),
            "missing required fields PUT /api/sync",
        )
