"""Fail closed on missing CodeQL reports or critical findings in either language."""
import json
from pathlib import Path
import sys

reports = sorted(Path(sys.argv[1]).rglob("*.sarif"))
if len(reports) < 2:
    raise SystemExit("Deux rapports CodeQL sont nécessaires")

critical = 0
for path in reports:
    runs = json.loads(path.read_text(encoding="utf-8"))["runs"]
    if not runs:
        raise SystemExit("Rapport CodeQL vide")
    for run in runs:
        tool = run["tool"]
        rules = {rule["id"]: rule for group in [tool["driver"], *tool.get("extensions", [])]
                 for rule in group.get("rules", [])}
        for result in run["results"]:
            rule = rules[result["ruleId"]]
            severity = float(rule.get("properties", {}).get("security-severity", 0))
            if severity >= 9:
                critical += 1
        print(f"- CodeQL {path.stem} · {len(run['results'])} signalement(s)")
print(f"- Critiques · {critical}")
if critical:
    raise SystemExit(1)
