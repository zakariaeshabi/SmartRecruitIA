"""Sonde TLS avec validation du certificat et du nom, sans modifier le DNS du PC."""
import argparse
import http.client
import json
import socket
import ssl
import statistics
import time

def probe(host,addr,port,ca,path):
    ctx=ssl.create_default_context(cafile=ca)
    start=time.perf_counter()
    with socket.create_connection((addr,port),timeout=8) as raw:
        with ctx.wrap_socket(raw,server_hostname=host) as sock:
            sock.sendall(f"GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n".encode())
            reply=http.client.HTTPResponse(sock)
            reply.begin()
            data=reply.read()
            ms=1000*(time.perf_counter()-start)
            return reply.status,data,ms,reply.getheader("X-SmartRecruit-Release"),sock.version()

def verify(host,addr,port,ca,expected,count):
    samples=[]
    for _ in range(count):
        status,body,ms,rev,tls=probe(host,addr,port,ca,"/api/health")
        health=json.loads(body)
        if status!=200 or health.get("service")!="smartrecruit-api" or health.get("status")!="UP":
            raise SystemExit("Échec de la sonde")
        if expected and rev!=expected:
            raise SystemExit(f"Version attendue {expected}, version reçue {rev}")
        samples.append(ms)
    for path,codes in [("/login",[200]),("/api/me",[401,403])]:
        if probe(host,addr,port,ca,path)[0] not in codes:
            raise SystemExit(f"Réponse inattendue sur {path}")
    print(json.dumps(dict(host=host,revision=rev,tls=tls,n=count,medianMs=round(statistics.median(samples),2),
        p95Ms=round(sorted(samples)[(count*95+99)//100-1],2),health="UP",privateRoute="protected")))
if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--host",default="recette.sr.test")
    p.add_argument("--addr",default="127.0.0.1")
    p.add_argument("--port",type=int,default=18443)
    p.add_argument("--ca",required=True)
    p.add_argument("--revision")
    p.add_argument("--count",type=int,default=20)
    a=p.parse_args()
    verify(a.host,a.addr,a.port,a.ca,a.revision,a.count)
