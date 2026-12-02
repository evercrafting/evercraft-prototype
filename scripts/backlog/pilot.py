"""Trusted coordinator. No shell commands are accepted from the queue or Codex."""
import argparse
import json
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPO = "evercrafting/evercraft-prototype"
TARGET = "refs/heads/codex/backlog-pilot-work"
SEED = "bf1aa30b3f928f8284efe4a41d8acb2f2c3e89e7"
QUEUE = "docs/BACKLOG-QUEUE.json"
LIMIT = 2
BLOCKERS = {"owner", "device", "credentials", "release", "environment"}


def git(work, *args):
    return subprocess.check_output(["git", "-C", str(work), *args], text=True).strip()


def load(path):
    return json.loads(path.read_text())


def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n")


def registry():
    return load(ROOT / QUEUE)


def choose(specs, progress):
    finished = {item["id"] for item in specs if item["status"] == "done"}
    finished.update(key for key, row in progress.items() if row["status"] == "done")
    blocked = [item["id"] for item in specs if item["repo"] == REPO and (
        item["status"] == "blocked" or progress.get(item["id"], {}).get("status") == "blocked"
    )]
    item = next((item for item in specs if item["repo"] == REPO and
                 item["status"] == "ready" and item["id"] not in progress and
                 set(item["dependsOn"]) <= finished), None)
    return item, blocked


def log(message):
    print(message, flush=True)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
            summary.write(f"- {message}\n")


def dry_run():
    items = [
        {"id": "await-phone", "repo": REPO, "status": "blocked", "dependsOn": []},
        {"id": "dummy-1", "repo": REPO, "status": "ready", "dependsOn": []},
        {"id": "dummy-2", "repo": REPO, "status": "ready", "dependsOn": ["dummy-1"]},
    ]
    progress = {}
    for slot in range(1, LIMIT + 1):
        item, skipped = choose(items, progress)
        assert item and item["id"] == f"dummy-{slot}" and skipped == ["await-phone"]
        log(f"SKIP {skipped[0]} (physical phone required)")
        log(f"START {item['id']}")
        assert not item["dependsOn"] or progress["dummy-1"]["status"] == "done"
        progress[item["id"]] = {"status": "done"}
        log(f"PASS {item['id']}")
    assert choose(items, progress)[0] is None
    log("STOP pilot limit reached (2/2)")


def reset(work):
    git(work, "reset", "--hard", "HEAD")
    git(work, "clean", "-fd")


def read_progress(work):
    state = work / QUEUE
    if not state.exists():
        return {}
    rows = {row["id"]: row for row in load(state)}
    return {key: rows[key]["pilot"] for key in rows if "pilot" in rows[key]}


def prepare(work, state, slot):
    progress = read_progress(work)
    item, blocked = choose(registry(), progress)
    log("Known blocked items skipped: " + ", ".join(blocked))
    if not item:
        log("STOP no runnable prototype work")
        return
    if slot not in range(1, LIMIT + 1):
        raise ValueError("Invalid slot")
    git(work, "status", "--porcelain")
    if git(work, "status", "--porcelain"):
        raise RuntimeError("Draft checkout is dirty")
    (work / ".pilot-result.json").unlink(missing_ok=True)
    write(state, {"item": item, "progress": progress})
    prompt = (
        "Read AGENTS.md and HANDOFF.md. Complete only this reviewed queue item. "
        "Do not touch workflow files, commits, or other tasks. Do not use credentials or external targets. "
        "Modify only these approved files: " + ", ".join(item["files"]) + ". "
        "Run the acceptance check. Write .pilot-result.json as {status: \"done\"} if the work is ready for tests, "
        "or {status: \"blocked\", kind: \"owner|device|credentials|release|environment\", detail: \"specific dependency\"} "
        "if external input is needed. JSON only in that file.\n" + item["definitionOfDone"]
    )
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        output.write(f"item={item['id']}\nprompt<<PILOT_PROMPT\n{prompt}\nPILOT_PROMPT\n")
    log(f"START {item['id']}: {item['title']}")


def paths(work, *args):
    out = subprocess.check_output(["git", "-C", str(work), *args, "-z"])
    return set(filter(None, out.decode().split("\0")))


def finish(work, state, outcome):
    data = load(state)
    item, progress = data["item"], data["progress"]
    submission = work / ".pilot-result.json"
    result = {"status": "failed", "detail": "Codex or acceptance failed"}
    if outcome == "success" and submission.is_file() and not submission.is_symlink():
        try:
            proposal = load(submission)
        except (ValueError, OSError):
            proposal = {}
        submission.unlink()
        if proposal.get("status") == "blocked" and proposal.get("kind") in BLOCKERS:
            detail = " ".join(str(proposal.get("detail", "")).split())[:250]
            if detail:
                result = {"status": "blocked", "detail": f"{proposal['kind']}: {detail}"}
        elif proposal.get("status") == "done":
            changed = paths(work, "diff", "--name-only", "HEAD") | paths(work, "ls-files", "--others", "--exclude-standard")
            if changed <= set(item["files"]) and changed and item["check"] in changed:
                checked = work / item["check"]
                check = subprocess.run(["node", "--test", str(checked)], cwd=work, check=False)
                regression = subprocess.run(["node", "--test", "tests/mechanic-tokens.test.cjs"], cwd=work, check=False)
                if not check.returncode and not regression.returncode:
                    result = {"status": "done", "detail": f"Passed node --test {item['check']} and mechanic token regressions"}
    if result["status"] != "done":
        reset(work)
    progress[item["id"]] = result
    rows = registry()
    for row in rows:
        if row["id"] in progress:
            row["pilot"] = progress[row["id"]]
            row["status"] = row["pilot"]["status"]
    write(work / QUEUE, rows)
    next_item, _ = choose(registry(), progress)
    handoff = work / "HANDOFF.md"
    with handoff.open("a") as out:
        out.write(f"\n- Pilot {item['id']}: {result['status']}. {result['detail']}. Draft branch only. "
                  f"Next runnable: {next_item['id'] if next_item else 'none'}.\n")
    git(work, "add", "-A")
    # Revalidate after tests in case they created or changed files.
    if not paths(work, "diff", "--cached", "--name-only") <= set(item["files"]) | {QUEUE, "HANDOFF.md"}:
        raise RuntimeError("Acceptance changed an unapproved path")
    git(work, "-c", "user.name=EverCraft pilot", "-c", "user.email=evercraft-pilot@users.noreply.github.com",
        "-c", "core.hooksPath=/dev/null", "commit", "-m", f"Pilot {item['id']}: {result['status']}")
    log(f"{result['status'].upper()} {item['id']}: {result['detail']}")
    # A model infrastructure failure stops the run; a task failure remains recorded.
    return 1 if outcome != "success" else 0


def verify_patch(work, base):
    commits = git(work, "rev-list", "--reverse", f"{base}..HEAD").splitlines()
    if not 1 <= len(commits) <= LIMIT:
        raise RuntimeError("Unexpected number of checkpoint commits")
    approved = {item["id"]: item for item in registry() if item["repo"] == REPO and item["status"] == "ready"}
    seen = set()
    for commit in commits:
        match = re.fullmatch(r"Pilot (P\d+): (done|blocked|failed)", git(work, "show", "-s", "--format=%s", commit))
        if not match or match[1] not in approved or match[1] in seen:
            raise RuntimeError("Unrecognized checkpoint")
        seen.add(match[1])
        changed = paths(work, "diff-tree", "--no-commit-id", "--name-only", "-r", commit)
        allowed = {QUEUE, "HANDOFF.md"} | (set(approved[match[1]]["files"]) if match[2] == "done" else set())
        if not {QUEUE, "HANDOFF.md"} <= changed <= allowed:
            raise RuntimeError("Checkpoint contains unapproved paths")
        tree = git(work, "ls-tree", "-r", commit)
        if any(line.startswith(("120000 ", "160000 ")) and line.split("\t")[-1] in changed for line in tree.splitlines()):
            raise RuntimeError("Checkpoint adds a symlink or submodule")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["dry-run", "prepare", "finish", "verify-patch"])
    parser.add_argument("--work", type=Path)
    parser.add_argument("--state", type=Path)
    parser.add_argument("--slot", type=int)
    parser.add_argument("--outcome")
    parser.add_argument("--base")
    args = parser.parse_args()
    if args.command == "dry-run":
        dry_run()
    elif args.command == "prepare":
        prepare(args.work, args.state, args.slot)
    elif args.command == "finish":
        raise SystemExit(finish(args.work, args.state, args.outcome))
    else:
        verify_patch(args.work, args.base)
