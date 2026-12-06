#!/usr/bin/env python3
"""Unified CLI runner for the Englishexam (read:on) 4-tier opaque-box E2E suite."""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import traceback
import unittest
from pathlib import Path
from typing import Any, TextIO

# Resolve REPO_ROOT and E2E_ROOT cleanly regardless of current working directory
_THIS_FILE = Path(__file__).resolve()
_E2E_ROOT = _THIS_FILE.parent
_REPO_ROOT = _E2E_ROOT.parent.parent

for _p in (str(_REPO_ROOT), str(_E2E_ROOT)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from tests.e2e.conftest import CTX  # noqa: E402
from tests.e2e.harness import HarnessPreflightError, ensure_dist_built  # noqa: E402

VALID_TIERS = (1, 2, 3, 4)


def parse_tiers(raw: str) -> list[int]:
    """Parse --tier value ('all', '1', '1,2', etc.) into deduplicated sorted tier numbers."""
    cleaned = raw.strip().lower()
    if cleaned == "all":
        return list(VALID_TIERS)
    tiers: list[int] = []
    for part in cleaned.split(","):
        tok = part.strip()
        if not tok:
            continue
        if tok == "all":
            return list(VALID_TIERS)
        if tok not in {"1", "2", "3", "4"}:
            raise argparse.ArgumentTypeError(
                f"Invalid tier {tok!r}. Expected 1, 2, 3, 4, all, or comma-separated list (e.g. 1,2)."
            )
        num = int(tok)
        if num not in tiers:
            tiers.append(num)
    if not tiers:
        raise argparse.ArgumentTypeError("At least one tier must be selected.")
    return sorted(tiers)


def _iter_test_cases(suite: unittest.TestSuite) -> list[unittest.TestCase]:
    cases: list[unittest.TestCase] = []
    for item in suite:
        if isinstance(item, unittest.TestSuite):
            cases.extend(_iter_test_cases(item))
        elif isinstance(item, unittest.TestCase):
            cases.append(item)
    return cases


def discover_tier_tests(tier: int, filter_substr: str | None = None) -> list[unittest.TestCase]:
    """Discover and deterministically sort tests in tests/e2e/tier{tier}/."""
    tier_dir = _E2E_ROOT / f"tier{tier}"
    if not tier_dir.is_dir():
        return []
    loader = unittest.TestLoader()
    suite = loader.discover(
        start_dir=str(tier_dir),
        pattern="test_*.py",
        top_level_dir=str(_REPO_ROOT),
    )
    cases = _iter_test_cases(suite)
    cases.sort(key=lambda tc: tc.id())
    if filter_substr:
        needle = filter_substr.lower()
        cases = [tc for tc in cases if needle in tc.id().lower()]
    return cases


class _TierTestResult(unittest.TestResult):
    """Custom unittest.TestResult capturing per-test timing, failure payloads, and preflight errors."""

    def __init__(self, stream: TextIO, verbose: bool = False, failfast: bool = False) -> None:
        super().__init__()
        self.stream = stream
        self.verbose = verbose
        self.failfast = failfast
        self.passed_count: int = 0
        self.preflight_error: HarnessPreflightError | None = None
        self.failure_records: list[dict[str, Any]] = []
        self._test_starts: dict[str, float] = {}

    def startTest(self, test: unittest.TestCase) -> None:
        super().startTest(test)
        self._test_starts[test.id()] = time.monotonic()

    def _elapsed(self, test: unittest.TestCase) -> float:
        t0 = self._test_starts.get(test.id())
        return (time.monotonic() - t0) if t0 is not None else 0.0

    def addSuccess(self, test: unittest.TestCase) -> None:
        super().addSuccess(test)
        self.passed_count += 1
        if self.verbose:
            self.stream.write(f"  PASS  {test.id()} ({self._elapsed(test):.2f}s)\n")
            self.stream.flush()

    def addFailure(self, test: unittest.TestCase, err: Any) -> None:
        super().addFailure(test, err)
        tb_str = self._exc_info_to_string(err, test)
        self.failure_records.append(
            {
                "testId": test.id(),
                "status": "failed",
                "durationSec": round(self._elapsed(test), 3),
                "message": str(err[1]) if err and len(err) > 1 else "",
                "traceback": tb_str,
            }
        )
        if self.verbose:
            self.stream.write(f"  FAIL  {test.id()} ({self._elapsed(test):.2f}s)\n")
            self.stream.flush()

    def addError(self, test: unittest.TestCase, err: Any) -> None:
        super().addError(test, err)
        if err and len(err) > 1 and isinstance(err[1], HarnessPreflightError):
            if self.preflight_error is None:
                self.preflight_error = err[1]
            self.stop()
        tb_str = self._exc_info_to_string(err, test)
        self.failure_records.append(
            {
                "testId": test.id(),
                "status": "error",
                "durationSec": round(self._elapsed(test), 3),
                "message": str(err[1]) if err and len(err) > 1 else "",
                "traceback": tb_str,
            }
        )
        if self.verbose:
            self.stream.write(f"  ERROR {test.id()} ({self._elapsed(test):.2f}s)\n")
            self.stream.flush()

    def addSkip(self, test: unittest.TestCase, reason: str) -> None:
        super().addSkip(test, reason)
        if self.verbose:
            self.stream.write(f"  SKIP  {test.id()} ({reason})\n")
            self.stream.flush()


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="run-e2e.py",
        description="Run the Englishexam (read:on) 4-tier opaque-box E2E test suite.",
    )
    parser.add_argument(
        "--tier",
        default="all",
        help="Tier to run: 1, 2, 3, 4, all, or comma-separated list e.g. 1,2 (default: all)",
    )
    parser.add_argument(
        "--base-url",
        default=None,
        help="Target an already-running server URL (overrides E2E_BASE_URL; skips local wrangler dev)",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="Discover and print sorted test IDs + counts per tier without starting Wrangler or Chromium",
    )
    parser.add_argument(
        "--json",
        nargs="?",
        const="-",
        default=None,
        metavar="PATH",
        help="Emit machine-readable JSON summary to PATH (or stdout if '-' / omitted)",
    )
    parser.add_argument(
        "--filter",
        "-k",
        dest="filter_substr",
        default=None,
        help="Only run/list tests whose dotted test ID contains SUBSTR (case-insensitive)",
    )
    build_grp = parser.add_mutually_exclusive_group()
    build_grp.add_argument(
        "--build",
        action="store_true",
        help="Run 'npm run build' once before starting local wrangler dev",
    )
    build_grp.add_argument(
        "--no-build",
        action="store_true",
        help="Fail immediately (exit 2) if dist/index.html is missing instead of auto-building",
    )
    parser.add_argument(
        "--fail-fast",
        action="store_true",
        help="Stop after the first failing or erroring test",
    )
    parser.add_argument(
        "--invite-code",
        default=None,
        help="Existing invite code when running against external --base-url (or E2E_INVITE_CODE)",
    )
    parser.add_argument(
        "--artifacts-dir",
        default=None,
        help="Save failure screenshots & browser diagnostics to PATH (default: disabled)",
    )
    parser.add_argument(
        "--verbose",
        "-v",
        action="store_true",
        help="Print per-test PASS/FAIL/ERROR/SKIP status and timing lines",
    )
    return parser


def _print_summary_table(
    stream: TextIO,
    tiers_data: dict[str, dict[str, Any]],
    summary: dict[str, Any],
) -> None:
    stream.write("\n")
    header = f"{'Tier':<8} | {'Total':>5} | {'Passed':>6} | {'Failed':>6} | {'Errors':>6} | {'Skipped':>7} | {'Duration':>8}\n"
    sep = "-" * (len(header) - 1) + "\n"
    stream.write(header)
    stream.write(sep)
    for tier_key, info in tiers_data.items():
        stream.write(
            f"{'Tier ' + tier_key:<8} | {info['total']:>5} | {info['passed']:>6} | "
            f"{info['failed']:>6} | {info['errors']:>6} | {info['skipped']:>7} | {info['durationSec']:>7.2f}s\n"
        )
    stream.write(sep)
    stream.write(
        f"{'TOTAL':<8} | {summary['total']:>5} | {summary['passed']:>6} | "
        f"{summary['failed']:>6} | {summary['errors']:>6} | {summary['skipped']:>7} | {summary['durationSec']:>7.2f}s\n"
    )
    stream.flush()


def _emit_json(json_target: str | None, payload: dict[str, Any]) -> None:
    if not json_target:
        return
    serialized = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    if json_target == "-":
        sys.stdout.write(serialized)
        sys.stdout.flush()
    else:
        out_path = Path(json_target)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(serialized, encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    try:
        selected_tiers = parse_tiers(args.tier)
    except argparse.ArgumentTypeError as exc:
        parser.error(str(exc))

    human_out: TextIO = sys.stderr if args.json == "-" else sys.stdout

    discovered: dict[int, list[unittest.TestCase]] = {
        t: discover_tier_tests(t, filter_substr=args.filter_substr) for t in selected_tiers
    }
    total_discovered = sum(len(cases) for cases in discovered.values())

    # --list mode: deterministic discovery without starting Wrangler or Chromium
    if args.list:
        list_tiers_json: dict[str, Any] = {}
        for t in selected_tiers:
            ids = [tc.id() for tc in discovered[t]]
            list_tiers_json[str(t)] = {"count": len(ids), "tests": ids}
            human_out.write(f"Tier {t}: {len(ids)} tests\n")
            for tid in ids:
                human_out.write(f"  {tid}\n")
        human_out.write(f"Total: {total_discovered} tests\n")
        human_out.flush()
        _emit_json(args.json, {"mode": "list", "total": total_discovered, "tiers": list_tiers_json})
        return 0

    if total_discovered == 0:
        human_out.write(
            f"No E2E tests discovered for tier(s) {selected_tiers}"
            + (f" matching filter {args.filter_substr!r}" if args.filter_substr else "")
            + ".\n"
        )
        human_out.flush()
        _emit_json(
            args.json,
            {
                "baseUrl": args.base_url or os.environ.get("E2E_BASE_URL") or None,
                "mode": "external" if (args.base_url or os.environ.get("E2E_BASE_URL")) else "local-wrangler",
                "apiReady": None,
                "tiers": {
                    str(t): {
                        "total": 0,
                        "passed": 0,
                        "failed": 0,
                        "errors": 0,
                        "skipped": 0,
                        "durationSec": 0.0,
                        "failures": [],
                    }
                    for t in selected_tiers
                },
                "summary": {
                    "total": 0,
                    "passed": 0,
                    "failed": 0,
                    "errors": 0,
                    "skipped": 0,
                    "durationSec": 0.0,
                },
            },
        )
        return 1

    build_mode = "always" if args.build else ("never" if args.no_build else "auto")
    effective_base_url = args.base_url or (os.environ.get("E2E_BASE_URL") or "").strip() or None
    effective_invite = args.invite_code or (os.environ.get("E2E_INVITE_CODE") or "").strip() or None

    CTX.configure(
        base_url=effective_base_url,
        invite_code=effective_invite,
        artifacts_dir=args.artifacts_dir,
        build_mode=build_mode,
        repo_root=_REPO_ROOT,
    )

    # Up-front preflight for local --build (build once across all tiers) or --no-build
    if CTX.is_local_managed and build_mode in {"always", "never"}:
        try:
            ensure_dist_built(_REPO_ROOT, build_mode=build_mode)
        except HarnessPreflightError as exc:
            human_out.write(f"[HARNESS PREFLIGHT ERROR] {exc}\n")
            human_out.flush()
            _emit_json(args.json, {"error": str(exc), "exitCode": 2})
            return 2

    tiers_report: dict[str, dict[str, Any]] = {}
    all_failures: list[dict[str, Any]] = []
    last_base_url: str | None = effective_base_url
    last_api_ready: bool | None = None
    preflight_failed: HarnessPreflightError | None = None

    overall_start = time.monotonic()
    stop_all_tiers = False

    for t in selected_tiers:
        cases = discovered[t]
        if not cases:
            tiers_report[str(t)] = {
                "total": 0,
                "passed": 0,
                "failed": 0,
                "errors": 0,
                "skipped": 0,
                "durationSec": 0.0,
                "failures": [],
            }
            continue

        if stop_all_tiers:
            break

        CTX.current_tier = t
        human_out.write(f"\n=== Running Tier {t} ({len(cases)} tests) ===\n")
        human_out.flush()

        tier_start = time.monotonic()
        suite = unittest.TestSuite(cases)
        result = _TierTestResult(stream=human_out, verbose=args.verbose, failfast=args.fail_fast)

        try:
            suite.run(result)
        except HarnessPreflightError as exc:
            preflight_failed = exc
            stop_all_tiers = True
        except KeyboardInterrupt:
            human_out.write("\nInterrupted by user; tearing down resources...\n")
            human_out.flush()
            CTX.reset_tier_resources()
            return 130
        except Exception as exc:
            human_out.write(f"\n[UNEXPECTED RUNNER ERROR] {exc}\n{traceback.format_exc()}\n")
            human_out.flush()
            preflight_failed = HarnessPreflightError(str(exc))
            stop_all_tiers = True
        finally:
            if CTX._server is not None:
                last_base_url = CTX._server.base_url
                last_api_ready = CTX._server.api_ready
            CTX.reset_tier_resources()

        tier_dur = round(time.monotonic() - tier_start, 3)
        if result.preflight_error is not None:
            preflight_failed = result.preflight_error
            stop_all_tiers = True

        tier_info = {
            "total": result.testsRun,
            "passed": result.passed_count,
            "failed": len(result.failures),
            "errors": len(result.errors),
            "skipped": len(result.skipped),
            "durationSec": tier_dur,
            "failures": result.failure_records,
        }
        tiers_report[str(t)] = tier_info
        all_failures.extend(result.failure_records)

        if args.fail_fast and (result.failures or result.errors):
            stop_all_tiers = True

    total_duration = round(time.monotonic() - overall_start, 3)
    summary = {
        "total": sum(v["total"] for v in tiers_report.values()),
        "passed": sum(v["passed"] for v in tiers_report.values()),
        "failed": sum(v["failed"] for v in tiers_report.values()),
        "errors": sum(v["errors"] for v in tiers_report.values()),
        "skipped": sum(v["skipped"] for v in tiers_report.values()),
        "durationSec": total_duration,
    }

    _print_summary_table(human_out, tiers_report, summary)

    if all_failures:
        human_out.write("\n=== Failure & Error Diagnostics ===\n")
        for rec in all_failures:
            human_out.write(f"\n[{rec['status'].upper()}] {rec['testId']} ({rec['durationSec']:.2f}s)\n")
            human_out.write(rec["traceback"].rstrip() + "\n")
        human_out.flush()

    if preflight_failed is not None:
        human_out.write(f"\n[HARNESS PREFLIGHT / STARTUP ERROR] {preflight_failed}\n")
        human_out.flush()

    json_payload = {
        "baseUrl": last_base_url,
        "mode": "local-wrangler" if CTX.is_local_managed else "external",
        "apiReady": last_api_ready,
        "tiers": tiers_report,
        "summary": summary,
    }
    if preflight_failed is not None:
        json_payload["preflightError"] = str(preflight_failed)
    _emit_json(args.json, json_payload)

    if preflight_failed is not None:
        return 2
    if summary["total"] == 0 or summary["failed"] > 0 or summary["errors"] > 0:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
