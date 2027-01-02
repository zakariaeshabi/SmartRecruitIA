"""Create namespace-scoped test secrets. No secret values in Helm or the working tree."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile

def run(*cmd, data=None, cwd=None):
    return subprocess.run(cmd, cwd=cwd, input=data, stdout=subprocess.PIPE, check=True).stdout

def prepare(env, domain, context, out, private):
    ns = 'sr-' + env
    host = env + '.' + domain
    if not re.fullmatch(r'[a-z0-9.-]+', domain) or not context:
        raise ValueError('Invalid target')
    def kube(*args, data=None):
        return run('kubectl', '--context', context, '-n', ns, *args, data=data)
    def exists(kind, name):
        return bool(kube('get', kind, name, '--ignore-not-found', '-o', 'name').strip())
    if not exists('namespace', ns):
        kube('create','namespace',ns)
    def create(name, obj, kind='Opaque'):
        enc = {k:base64.b64encode(v if isinstance(v,bytes) else v.encode()).decode() for k,v in obj.items()}
        manifest = dict(kind='Secret', apiVersion='v1', metadata={'name':name}, type=kind, data=enc)
        kube('create','-f','-',data=json.dumps(manifest).encode())
    if not exists('secret','runtime'):
        if exists('pvc','db-data'):
            raise RuntimeError('Existing data without runtime secret. Restore the original secret.')
        create('runtime',dict(DB_PASSWORD=secrets.token_hex(32), JWT_SECRET=base64.b64encode(secrets.token_bytes(48))))
    if private and not exists('secret','ghcr'):
        token = base64.b64encode((os.environ['GHCR_USER']+':'+os.environ['GHCR_READ_TOKEN']).encode()).decode()
        create('ghcr',{'.dockerconfigjson':json.dumps({'auths':{'ghcr.io':{'auth':token}}})},'kubernetes.io/dockerconfigjson')
    tls = [exists('secret',key) for key in ['sr-ca','api-tls','web-tls','db-tls']]
    if any(tls) and not all(tls):
        raise RuntimeError('Partial PKI. Restore the complete set before continuing.')
    if not any(tls):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            def ssl(*args):
                return run('openssl',*args,cwd=tmp)
            def key(file):
                ssl('genpkey','-algorithm','EC','-pkeyopt','ec_paramgen_curve:P-256','-out',file)
            key('ca.key')
            ssl('req','-x509','-new','-key','ca.key','-days','400','-subj','/CN='+ns+' CA',
                '-addext','basicConstraints=critical,CA:TRUE','-out','ca.crt')
            ca=(work/'ca.crt').read_bytes()
            for app in ['api','web','db']:
                key('tls.key')
                ssl('req','-new','-key','tls.key','-subj','/CN='+app,'-out','request')
                alt='DNS:'+app+',DNS:'+app+'.'+ns+'.svc.cluster.local'
                if app=='web':
                    alt+=',DNS:'+host
                (work/'ext').write_text('subjectAltName='+alt+'\nextendedKeyUsage=serverAuth\n')
                ssl('x509','-req','-in','request','-CA','ca.crt','-CAkey','ca.key','-CAcreateserial',
                    '-out','tls.crt','-days','365','-extfile','ext')
                create(app+'-tls', {s:(work/s).read_bytes() for s in ['ca.crt','tls.crt','tls.key']},'kubernetes.io/tls')
            create('sr-ca',{'ca.crt':ca})
    # Independent CA for telemetry and test mail, including upgrades of existing labs.
    services = ['mail','prometheus','probe','alertmanager','loki','grafana']
    ops = [exists('secret',name) for name in ['ops-ca']+[s+'-tls' for s in services]]
    if any(ops) and not all(ops):
        raise RuntimeError('Incomplete telemetry PKI. Restore its secrets before deploying.')
    if not any(ops):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            def cmd(*args):
                return run(*args, cwd=tmp)
            cmd('openssl','req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256',
                '-nodes','-keyout','issuer.key','-days','400','-subj','/CN='+ns+' Operations CA',
                '-addext','basicConstraints=critical,CA:TRUE','-out','ca.crt')
            # Contains only public trust anchors, never a private key.
            cmd('keytool','-importcert','-noprompt','-alias','mail','-file','ca.crt',
                '-storetype','JKS','-keystore','anchors.jks','-storepass','changeit')
            for service in services:
                cmd('openssl','req','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes',
                    '-keyout','tls.key','-subj','/CN='+service,'-out','request')
                sans = 'DNS:'+service+',DNS:'+service+'.'+ns+'.svc.cluster.local,IP:127.0.0.1'
                (work/'ext').write_text('subjectAltName='+sans+'\nextendedKeyUsage=serverAuth\n')
                cmd('openssl','x509','-req','-in','request','-CA','ca.crt','-CAkey','issuer.key',
                    '-CAcreateserial','-out','tls.crt','-days','365','-extfile','ext')
                create(service+'-tls',{s:(work/s).read_bytes() for s in ['tls.crt','tls.key']},'kubernetes.io/tls')
            create('ops-ca',{s:(work/s).read_bytes() for s in ['ca.crt','anchors.jks']})
    if out:
        out.with_suffix('.ops.crt').write_bytes(base64.b64decode(kube('get','secret','ops-ca','-o','jsonpath={.data.ca\\.crt}')))
        out.write_bytes(base64.b64decode(kube('get','secret','sr-ca','-o','jsonpath={.data.ca\\.crt}')))
    print(ns,host,'ready')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('env',choices=['dev','recette','production'])
    p.add_argument('--domain',default='sr.test')
    p.add_argument('--context',required=True)
    p.add_argument('--ca',type=Path)
    p.add_argument('--private',action='store_true')
    a=p.parse_args()
    prepare(a.env,a.domain,a.context,a.ca,a.private)
