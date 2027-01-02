"""Validate the local lab across authenticated TLS channels, without reading real mail."""
import contextlib
import datetime as dt
import json
import os
from pathlib import Path
import re
import secrets
import ssl
import subprocess
import sys
import socket
import time
import urllib.parse as url
import urllib.request as http

root = Path(__file__).resolve().parent
mode = sys.argv[1:]
if mode not in ([], ["--azure-recette"], ["--azure-production"]):
    raise SystemExit("Expected --azure-recette, --azure-production or no arguments for the local lab")
azure = bool(mode)
production = mode == ["--azure-production"]
if azure and socket.gethostname() != "sr-k3s":
    raise SystemExit("Run the Azure check directly on the demonstration node")
stage = "production" if production else "recette"
os.environ["KUBECONFIG"] = "/etc/rancher/k3s/k3s.yaml" if azure else str(root / ".lab/kubeconfig")
context = "default" if azure else "k3d-sr-emsi-24"
if subprocess.check_output(["kubectl", "config", "current-context"], text=True).strip() != context:
    raise SystemExit("Unexpected cluster")
base = ["kubectl", "--context", context, "-n", "sr-" + stage]
vault = Path("/var/lib/sr-demo") if azure else root / ".lab"
tls = ssl.create_default_context(cafile=str(vault / (stage + ".ops.crt")))
client = http.build_opener(http.ProxyHandler({}), http.HTTPSHandler(context=tls))


@contextlib.contextmanager
def forward(service, port):
    proc = subprocess.Popen(base + ["port-forward", "--address=127.0.0.1", "svc/" + service,
                                     ":" + str(port)], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        match = re.search(r"127\.0\.0\.1:(\d+)", proc.stdout.readline())
        if not match:
            raise RuntimeError("Cannot open tunnel to " + service)
        yield "https://127.0.0.1:" + match[1] + "/"
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def fetch(base_url, path, data=None):
    req = http.Request(base_url + path, data=data, headers={"Content-Type": "application/json"})
    with client.open(req, timeout=10) as reply:
        return json.load(reply) if data is None else reply.status


def check():
    with contextlib.ExitStack() as stack:
        prom, logs, graf, alerts, inbox = [
            stack.enter_context(forward(service, port)) for service, port in (
                ("prometheus", 9090), ("loki", 3100), ("grafana", 3000),
                ("alertmanager", 9093), ("mail", 8025))]
        required = ("probe_success", "process_cpu_usage", "jvm_memory_used_bytes",
                    "http_server_requests_seconds_count")
        # A rolling restart can take longer than the DNS refresh and one scrape.
        for _ in range(36):
            series = {metric: fetch(prom, "api/v1/query?query=" + metric)["data"]["result"]
                      for metric in required}
            if all(series.values()) and series["probe_success"][0]["value"][1] == "1":
                break
            time.sleep(3)
        else:
            raise RuntimeError("Telemetry missing or health probe failed: " +
                               str([key for key in required if not series[key]]))
        print("Prometheus", {key: len(val) for key, val in series.items()})
        for _ in range(20):
            events = fetch(logs, "loki/api/v1/query_range?query=" + url.quote('{job="smartrecruit"}') + "&limit=5")
            if events["data"]["result"]:
                break
            time.sleep(3)
        else:
            raise RuntimeError("No SmartRecruit logs")
        print("Loki: logs received over TLS")
        dashboard = fetch(graf, "api/dashboards/uid/sr-ops")["dashboard"]
        if not dashboard["panels"]:
            raise RuntimeError("Empty dashboard")
        print("Grafana:", len(dashboard["panels"]), "panels")
        proxy = fetch(graf, "api/datasources/proxy/uid/metrics/api/v1/query?query=probe_success")
        if not proxy["data"]["result"]:
            raise RuntimeError("No metrics via Grafana")
        if not fetch(graf, "api/datasources/proxy/uid/logs/loki/api/v1/labels")["data"]:
            raise RuntimeError("No logs via Grafana")
        if production:
            print("Production monitoring OK, no synthetic alerts")
            return
        run = "Exercice" + secrets.token_hex(4)
        now = dt.datetime.now(dt.timezone.utc)
        names = ["ApiIndisponible", "LatenceElevee", "ErreursServeur"]
        batch = [dict(labels=dict(alertname=name, exercise=run), annotations=dict(summary=run),
                      startsAt=now.isoformat(), endsAt=(now + dt.timedelta(minutes=3)).isoformat())
                 for name in names]
        print("Alertmanager", fetch(alerts, "api/v2/alerts", json.dumps(batch).encode()))
        found = set()
        for _ in range(50):
            for message in fetch(inbox, "api/v1/messages")["messages"]:
                if not any(x["Address"] == "exploitation@smartrecruit.test" for x in message["To"]):
                    continue
                body = fetch(inbox, "api/v1/message/" + message["ID"])
                text = body["HTML"] + body["Text"] + body["Subject"]
                if run in text:
                    found.update(name for name in names if name in text)
            if len(found) == 3:
                print("Mailpit: 3/3 alerts received via STARTTLS")
                return
            time.sleep(2)
        raise RuntimeError("Incomplete SMTP notification drill")


if __name__ == "__main__":
    check()
