#!/usr/bin/env bash
set -euo pipefail
out=devops-reports
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/trivy.tar.gz" "$tmp/trivy"; rmdir "$tmp"' EXIT
curl -fsSL --retry 3 https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz -o "$tmp/trivy.tar.gz"
echo "c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6  $tmp/trivy.tar.gz" | sha256sum --check
tar -xzf "$tmp/trivy.tar.gz" -C "$tmp" trivy
for service in api web; do
  image="smartrecruitia-${service}:check"
  "$tmp/trivy" image --image-src docker --format cyclonedx --output "$out/$service.cdx.json" "$image"
  "$tmp/trivy" image --image-src docker --scanners vuln --severity HIGH,CRITICAL --no-progress \
    --format json --output "$out/$service.vulns.json" "$image"
done
# Report all high and critical findings. Block every critical finding, even without a fix.
python3 - <<'PY' | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
from pathlib import Path
import json, sys
print("## Trivy\n| Image | Élevées | Critiques | Critiques avec correctif |\n|---|---:|---:|---:|")
blocked = False
for image in ["api", "web"]:
    results = json.loads(Path(f"devops-reports/{image}.vulns.json").read_text())["Results"]
    issues = [v for result in results for v in result.get("Vulnerabilities", [])]
    critical = [v for v in issues if v["Severity"] == "CRITICAL"]
    fixed = [v for v in critical if v.get("FixedVersion")]
    print(f"| {image} | {len(issues)-len(critical)} | {len(critical)} | {len(fixed)} |")
    for finding in issues:
        if finding["VulnerabilityID"] == "CVE-2026-142242":
            fix = finding.get("FixedVersion")
            msg = (f"Correctif disponible ({fix}). Mettre à jour jjwt.version et retester les sessions."
                   if fix else "Aucun correctif annoncé. Conserver le refus des JWT compressés et des JWE.")
            print(f"::warning title=JJWT CVE-2026-142242 ({image})::{msg}", file=sys.stderr)
            blocked |= bool(fix)
    for v in critical:
        print(v["VulnerabilityID"], v["PkgName"], v.get("FixedVersion", "no fix"), file=sys.stderr)
    blocked |= bool(critical)
sys.exit(int(blocked))
PY
