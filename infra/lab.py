"""Create isolated test environments and promote only a validated pair of images."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

from prepare import prepare
from verify import verify

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'infra' / '.lab'
CLUSTER = 'sr-emsi-24'
CONTEXT = 'k3d-' + CLUSTER
PY = sys.executable
TF = ['terraform', '-chdir=infra/terraform']
SERVICES = ('api', 'web')


def run(*cmd):
    subprocess.run(cmd, check=True)


def read(*cmd):
    return subprocess.check_output(cmd, text=True).strip()


def check(stage, version=None):
    for attempt in range(18):
        try:
            verify(stage + '.sr.test', '127.0.0.1', 18443, WORK / (stage + '.crt'), version, 20)
            return
        except (Exception, SystemExit):
            if attempt == 17:
                raise
            time.sleep(2)


def deploy(stage, version, monitor):
    host = stage + '.sr.test'
    prepare(stage, 'sr.test', CONTEXT, WORK / (stage + '.crt'), False)
    run('helm', 'upgrade', '--install', 'sr', 'infra/chart', '-n', 'sr-' + stage,
        '--kube-context', CONTEXT, '--atomic', '--timeout', '10m',
        '--set-string', 'host=' + host, '--set-string', 'origin=https://' + host + ':18443',
        '--set-string', 'tag=' + version, '--set-string', 'revision=' + version,
        '--set', 'monitoring=' + str(monitor).lower())
    check(stage, version)


def receipt():
    images = json.loads(read('kubectl', '-n', 'sr-recette', 'get', 'deploy', 'api', 'web', '-o', 'json'))
    return {d['metadata']['name']: d['spec']['template']['spec']['containers'][0]['image']
            for d in images['items']}


def main():
    p = argparse.ArgumentParser()
    p.add_argument('action', choices=['up', 'rebuild', 'promote', 'check', 'down'])
    p.add_argument('--verified', action='store_true', help='Use images from the CI test stage')
    p.add_argument('--monitoring', action='store_true')
    p.add_argument('--approve', help='Exact release printed by up or rebuild')
    p.add_argument('--erase-lab', action='store_true')
    args = p.parse_args()
    os.chdir(ROOT)
    WORK.mkdir(exist_ok=True, mode=0o700)
    kube = WORK / 'kubeconfig'
    os.environ['KUBECONFIG'] = str(kube)
    interpreter = "-var=python=" + PY
    manifest = WORK / 'recette.json'
    if args.action in ['up', 'rebuild', 'down']:
        run(*TF, 'init', '-input=false')
        if args.action in ['down', 'rebuild']:
            if not args.erase_lab:
                p.error('Specify --erase-lab to remove only the disposable cluster and its volumes')
            run(*TF, 'destroy', '-auto-approve', '-input=false', interpreter)
            manifest.unlink(missing_ok=True)
            kube.unlink(missing_ok=True)
            if args.action == 'down':
                return
        manifest.unlink(missing_ok=True)
        ids = []
        for app, folder in zip(SERVICES, ['backend', 'frontend']):
            img = f'smartrecruitia-{app}:check' if args.verified else f'{CLUSTER}/{app}:built'
            if not args.verified:
                run('docker', 'build', '-t', img, folder)
            ids.append(read('docker', 'image', 'inspect', '--format', '{{.Id}}', img))
        version = 'pair-' + hashlib.sha256(''.join(ids).encode()).hexdigest()[:16]
        tags = [f'{CLUSTER}/{app}:{version}' for app in SERVICES]
        for image, tag in zip(ids, tags):
            run('docker', 'tag', image, tag)
        run(*TF, 'apply', '-auto-approve', '-input=false', interpreter)
        with kube.open('w', encoding='utf-8') as out:
            subprocess.run(['k3d', 'kubeconfig', 'get', CLUSTER], stdout=out, check=True)
        kube.chmod(0o600)
    if not kube.exists() or read('kubectl', 'config', 'current-context') != CONTEXT:
        sys.exit('Unexpected Kubernetes context')
    if args.action in ['up', 'rebuild']:
        run('k3d', 'image', 'import', '-c', CLUSTER, *tags)
        for attempt in range(180):
            if (read('kubectl', 'get', 'crd', 'serverstransports.traefik.io', '--ignore-not-found', '-o', 'name')
                    and read('kubectl', '-n', 'kube-system', 'get', 'deploy', 'traefik', '--ignore-not-found', '-o', 'name')):
                break
            time.sleep(2)
        else:
            sys.exit('Traefik absent après six minutes. Vérifiez les téléchargements de K3s.')
        run('kubectl', '-n', 'kube-system', 'rollout', 'status', 'deploy/traefik', '--timeout=180s')
        deploy('dev', version, False)
        deploy('recette', version, args.monitoring)
        if receipt() != dict(zip(SERVICES, tags)):
            sys.exit('Unexpected release')
        manifest.write_text(json.dumps(dict(version=version, images=receipt())), encoding='utf-8')
        print('Version en recette :', version)
    elif args.action == 'promote':
        record = json.loads(manifest.read_text(encoding='utf-8'))
        if (not args.approve or args.approve != record['version']
                or receipt() != record['images']
                or any(image != f'{CLUSTER}/{app}:{args.approve}' for app, image in receipt().items())):
            sys.exit('La paire approuvée doit correspondre à la recette en cours.')
        check('recette', args.approve)
        deploy('production', args.approve, args.monitoring)
    else:
        for stage in ('dev', 'recette', 'production'):
            if read('kubectl', 'get', 'namespace', 'sr-' + stage, '--ignore-not-found', '-o', 'name'):
                check(stage)
        run(PY, 'infra/rehearse.py', str(WORK / 'recette.crt'))
        if read('kubectl', '-n', 'sr-recette', 'get', 'svc', 'prometheus', '--ignore-not-found', '-o', 'name'):
            run(PY, 'infra/check_monitoring.py')


if __name__ == '__main__':
    main()
