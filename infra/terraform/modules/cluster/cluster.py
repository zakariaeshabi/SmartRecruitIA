"""Bind a disposable single-node K3s network and its local storage to this TF state."""
import json
import subprocess
import sys

mode, instance, image, port = sys.argv[1:]
name = 'sr-emsi-24'
label = 'smartrecruit.infra.owner'
clusters = json.loads(subprocess.check_output(['k3d', 'cluster', 'list', '-o', 'json'])) or []
exists = any(c['name'] == name for c in clusters)
if mode == 'create':
    if exists:
        sys.exit('Un laboratoire existe déjà. Aucune adoption automatique.')
    subprocess.run(['k3d', 'cluster', 'create', name, '--image', image,
        '--runtime-label', f'{label}={instance}@server:0',
        '--api-port', '127.0.0.1:16553', '-p', f'127.0.0.1:{port}:443@loadbalancer',
        '--kubeconfig-update-default=false', '--kubeconfig-switch-context=false',
        '--timeout', '240s'], check=True)
elif mode == 'delete' and exists:
    owner = subprocess.check_output(['docker', 'inspect', 'k3d-' + name + '-server-0',
        '--format', '{{index .Config.Labels "smartrecruit.infra.owner"}}'], text=True).strip()
    if owner != instance:
        sys.exit('Destruction refusée. Ce cluster ne correspond pas à cet état Terraform.')
    subprocess.run(['k3d', 'cluster', 'delete', name], check=True)
