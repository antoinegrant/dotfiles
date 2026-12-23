#!/usr/bin/env python3
"""Turn tasks/NN-*.md into GitHub issues and a project board. Idempotent.

Usage: board.py issues PLAN.json [--dry-run]
       board.py project PLAN.json [--dry-run]

PLAN.json: {"repo": "owner/name", "project_title": "Name", "done": [1],
            "tasks": {"1": {"milestone": "M1 Foundation", "label": "scaffold"}, ...}}
Needs `gh` logged in (scopes repo, project). Run from the repo root.
"""
import glob, json, re, subprocess, sys

STATUSES = [("Todo", "GRAY", "Not started"),
            ("In Progress", "YELLOW", "An agent session is building it"),
            ("Review", "ORANGE", "Committed; review agent and PR review pending"),
            ("Done", "GREEN", "Checks pass, reviewed, merged")]
COLORS = ["1d76db", "0e8a16", "5319e7", "fbca04", "a4a4a4", "d93f0b", "0052cc"]


def gh(*args, dry=False, write=False):
    if dry and write:
        print("DRY:", "gh", *args)
        return ""
    return subprocess.check_output(["gh", *args], text=True).strip()


def section(txt, name):
    m = re.search(r"^## " + name + r"\n(.*?)(?=^## |\Z)", txt, re.S | re.M)
    return m.group(1).strip() if m else ""


def load_tasks(plan):
    tasks = {}
    for f in sorted(glob.glob("tasks/[0-9][0-9]-*.md")):
        txt = open(f).read()
        n = int(re.match(r"tasks/(\d+)-", f).group(1))
        title = re.match(r"# \d+: (.*)", txt).group(1)
        dep = re.search(r"\*\*Depends on:\*\* (.*)", txt).group(1)
        deps = [int(x) for x in re.findall(r"\d+", dep)]
        size = re.search(r"\*\*Size:\*\* (.*)", txt)
        tasks[n] = dict(file=f, title=f"{n:02d}: {title}", deps=deps,
                        size=size.group(1) if size else "", txt=txt)
        if str(n) not in plan["tasks"]:
            sys.exit(f"task {n} has no milestone/label in the plan")
    return tasks


def cmd_issues(plan, dry):
    repo = plan["repo"]
    labels = {t["label"] for t in plan["tasks"].values()}
    have = set(gh("label", "list", "--repo", repo, "--json", "name", "--jq", ".[].name", "--limit", "200").split("\n"))
    for i, l in enumerate(sorted(labels)):
        if l not in have:
            gh("label", "create", l, "--color", COLORS[i % len(COLORS)], "--repo", repo, dry=dry, write=True)
    ms = {t["milestone"] for t in plan["tasks"].values()}
    have_ms = set(gh("api", f"repos/{repo}/milestones?state=all", "--jq", ".[].title").split("\n"))
    for m in sorted(ms):
        if m not in have_ms:
            gh("api", f"repos/{repo}/milestones", "-f", f"title={m}", dry=dry, write=True)
    existing = json.loads(gh("issue", "list", "--repo", repo, "--state", "all", "--limit", "500", "--json", "number,title"))
    by_title = {i["title"]: i["number"] for i in existing}
    tasks, num = load_tasks(plan), {}
    for n, t in tasks.items():
        if t["title"] in by_title:
            num[n] = by_title[t["title"]]
            continue
        blocked = ", ".join(f"#{num[d]} (task {d:02d})" for d in t["deps"] if d in num) or "nothing"
        checks = re.sub(r"^Written first.*\n", "", section(t["txt"], "Acceptance checks"), flags=re.M).strip()
        if n in plan.get("done", []):
            checks = checks.replace("- [ ]", "- [x]")
        body = f"""**Task file (source of truth for the agent):** [{t['file']}](https://github.com/{repo}/blob/main/{t['file']})
**Size:** {t['size']}
**Blocked by:** {blocked}

## Goal
{section(t['txt'], 'Goal')}

## Acceptance checks
Written first and seen failing before the code. Expected values come from the product doc, not from running the code.

{checks}

## Done when
Definition of done in [tasks/README.md](https://github.com/{repo}/blob/main/tasks/README.md).
"""
        open("/tmp/_board_body.md", "w").write(body)
        p = plan["tasks"][str(n)]
        out = gh("issue", "create", "--repo", repo, "--title", t["title"], "--body-file", "/tmp/_board_body.md",
                 "--label", p["label"], "--milestone", p["milestone"], dry=dry, write=True)
        num[n] = int(out.rsplit("/", 1)[1]) if out else 0
        if n in plan.get("done", []):
            gh("issue", "close", str(num[n]), "--repo", repo, "--comment", "Done before the board existed.", dry=dry, write=True)
    print(json.dumps({str(k): v for k, v in num.items()}))


def cmd_project(plan, dry):
    repo, title = plan["repo"], plan["project_title"]
    owner, name = repo.split("/")
    projects = json.loads(gh("project", "list", "--owner", owner, "--format", "json"))["projects"]
    proj = next((p for p in projects if p["title"] == title), None)
    if not proj:
        if dry:
            print("DRY: would create project", title)
            return
        proj = json.loads(gh("project", "create", "--owner", owner, "--title", title, "--format", "json"))
    n, pid = proj["number"], proj["id"]
    gh("project", "link", str(n), "--owner", owner, "--repo", name, dry=dry, write=True)
    fields = json.loads(gh("project", "field-list", str(n), "--owner", owner, "--format", "json"))["fields"]
    status = next(f for f in fields if f["name"] == "Status")
    opts = [o["name"] for o in status.get("options", [])]
    if "Review" not in opts:
        o = ",".join(f'{{name:"{a}",color:{b},description:"{c}"}}' for a, b, c in STATUSES)
        q = f'mutation($f:ID!){{updateProjectV2Field(input:{{fieldId:$f,name:"Status",singleSelectOptions:[{o}]}}){{projectV2Field{{... on ProjectV2SingleSelectField{{id}}}}}}}}'
        gh("api", "graphql", "-f", f"query={q}", "-f", f"f={status['id']}", dry=dry, write=True)
        fields = json.loads(gh("project", "field-list", str(n), "--owner", owner, "--format", "json"))["fields"]
        status = next(f for f in fields if f["name"] == "Status")
    opt = {o["name"]: o["id"] for o in status.get("options", [])}
    issues = json.loads(gh("issue", "list", "--repo", repo, "--state", "all", "--limit", "500", "--json", "number,title"))
    wanted = {i["title"]: i["number"] for i in issues if re.match(r"\d\d: ", i["title"])}
    listed = json.loads(gh("project", "item-list", str(n), "--owner", owner, "--limit", "500", "--format", "json"))["items"]
    has_status = {i["content"].get("number") for i in listed if i.get("status") and i.get("content")}
    for t, num in sorted(wanted.items()):
        tid = int(t[:2])
        item = gh("project", "item-add", str(n), "--owner", owner, "--url", f"https://github.com/{repo}/issues/{num}",
                  "--format", "json", "--jq", ".id", dry=dry, write=True)
        if item and not dry and num not in has_status:  # never overwrite progress on a rerun
            want = "Done" if tid in plan.get("done", []) else "Todo"
            gh("project", "item-edit", "--id", item, "--project-id", pid, "--field-id", status["id"],
               "--single-select-option-id", opt[want])
    print(f"project #{n}: https://github.com/users/{owner}/projects/{n}")


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("issues", "project"):
        sys.exit(__doc__)
    plan = json.load(open(sys.argv[2]))
    dry = "--dry-run" in sys.argv
    (cmd_issues if sys.argv[1] == "issues" else cmd_project)(plan, dry)
