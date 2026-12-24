"""Read back telemetry, run notification drills against an isolated Mailpit inbox only."""
import datetime as dt
import json
import secrets
import subprocess
import time
import urllib.parse as url
import urllib.request as http

ctx=subprocess.check_output(['kubectl','config','current-context'],text=True).strip()
if ctx!='k3d-sr-emsi-24':
    raise SystemExit('Only the local rehearsal cluster may receive drills')
base=['kubectl','--context',ctx,'-n','sr-recette']
def read(svc,query):
    return json.loads(subprocess.check_output(base+['get','--raw',
        '/api/v1/namespaces/sr-recette/services/'+svc+'/proxy/'+query]))

for expr in ('probe_success','process_cpu_usage','jvm_memory_used_bytes','http_server_requests_seconds_count'):
    result=read('prometheus:9090','api/v1/query?query='+url.quote(expr))['data']['result']
    if not result or (expr=='probe_success' and result[0]['value'][1]!='1'):
        raise SystemExit('Missing telemetry: '+expr)
    print(expr,len(result),'series')
print('Loki labels',read('loki:3100','loki/api/v1/labels')['data'])
logs=read('loki:3100','loki/api/v1/query_range?query='+url.quote('{job="smartrecruit"}')+'&limit=5')
if not logs['data']['result']:
    raise SystemExit('No access log in Loki')
print('Loki: HTTP logs found')
dashboard=read('grafana:3000','api/dashboards/uid/sr-ops')['dashboard']
print('Grafana:',len(dashboard['panels']),'panels')
forward=subprocess.Popen(base+['port-forward','--address=127.0.0.1','svc/alertmanager','19093:9093'],stdout=subprocess.PIPE)
try:
    if b'Forwarding' not in forward.stdout.readline():
        raise SystemExit('port unavailable')
    run='Exercice'+secrets.token_hex(4)
    now=dt.datetime.now(dt.timezone.utc)
    names=['ApiIndisponible','LatenceElevee','ErreursServeur']
    alerts=[dict(labels=dict(alertname=name,exercise=run),annotations=dict(summary=run),
                 startsAt=now.isoformat(),endsAt=(now+dt.timedelta(minutes=2)).isoformat()) for name in names]
    req=http.Request('http://127.0.0.1:19093/api/v2/alerts',data=json.dumps(alerts).encode(),
                     headers={'Content-Type':'application/json'})
    with http.build_opener(http.ProxyHandler({})).open(req,timeout=8) as reply:
        print('Alertmanager',reply.status)
    found=set()
    for attempt in range(50):
        for msg in read('mail:8025','api/v1/messages')['messages']:
            if not any(x['Address']=='exploitation@smartrecruit.test' for x in msg['To']):
                continue
            body=read('mail:8025','api/v1/message/'+msg['ID'])
            text=body['HTML']+body['Text']+body['Subject']
            if run in text:
                found.update(name for name in names if name in text)
        if len(found)==len(names):
            break
        time.sleep(2)
    if len(found)!=3:
        raise SystemExit('Incomplete SMTP notification drill')
    print('Mailpit: 3/3 alerts received, no external email sent.')
finally:
    forward.terminate()
    forward.wait(timeout=10)
