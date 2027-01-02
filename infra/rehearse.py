"""Exercise an actual Helm revision change, then roll back on the disposable k3d lab."""
import json
from pathlib import Path
import subprocess
import sys
import time
from verify import verify

ctx=subprocess.check_output(["kubectl","config","current-context"],text=True).strip()
if ctx!="k3d-sr-emsi-24":
    raise SystemExit("Refus hors du cluster de démonstration")
ca=Path(sys.argv[1])
args=["-n","sr-recette","--kube-context",ctx]
def health(tag):
    for i in range(15):
        try:
            verify("recette.sr.test","127.0.0.1",18443,ca,tag,20)
            return
        except (Exception,SystemExit):
            if i==14:
                raise
            time.sleep(1)
def deploy(tag):
    subprocess.run(["helm","upgrade","sr","infra/chart","--reuse-values","--set-string","revision="+tag,
                    "--atomic","--timeout","4m",*args],check=True)
    health(tag)
initial=json.loads(subprocess.check_output(["helm","get","values","sr","-o","json",*args]))
stable=initial.get("revision") or initial.get("tag","v1")
health(stable)
history=json.loads(subprocess.check_output(["helm","history","sr","-o","json",*args]))
target=str(history[-1]["revision"])
deploy("candidate")
start=time.monotonic()
subprocess.run(["helm","rollback","sr",target,"--wait","--timeout","4m",*args],check=True)
health(stable)
elapsed=time.monotonic()-start
print(f"Retour arrière vers la révision {target} vérifié en {elapsed:.1f} secondes")
if elapsed>=300:
    raise SystemExit("Objectif de cinq minutes dépassé")
