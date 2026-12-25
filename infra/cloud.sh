#!/usr/bin/env bash
# Linux control station. Only for an explicitly authorized, isolated OpenStack project.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
action=${1:?plan|up|rebuild|promote|destroy}
sha=${2:-}
case "$action" in plan|up|rebuild|promote|destroy) ;; *) exit 2;; esac
: "${OS_PROJECT_ID:?}" "${TF_HTTP_ADDRESS:?}" "${TF_HTTP_LOCK_ADDRESS:?}" "${TF_HTTP_UNLOCK_ADDRESS:?}"
for url in "$TF_HTTP_ADDRESS" "$TF_HTTP_LOCK_ADDRESS" "$TF_HTTP_UNLOCK_ADDRESS"; do
  [[ $url == https://* ]] || exit 2
done
tf() { terraform -chdir=infra/cloud "$@"; }
tf init -input=false -reconfigure
if [[ $action == plan ]]; then tf plan -input=false; exit; fi
[[ ${SR_AUTHORIZE_PROJECT:-} == "$OS_PROJECT_ID" ]] || { echo "Project approval required"; exit 1; }
[[ $(openstack token issue -f value -c project_id) == "$OS_PROJECT_ID" ]] || exit 1
if [[ $action != destroy ]]; then
  : "${SR_SSH_KEY:?}"
  [[ $sha =~ ^[a-f0-9]{40}$ && $sha == "$(git rev-parse HEAD)" ]] || exit 2
  git diff --quiet HEAD -- infra
  for service in api web; do
    docker manifest inspect "ghcr.io/zakariaeshabi/smartrecruitia-$service:sha-$sha" >/dev/null
  done
fi
if [[ $action == rebuild || $action == destroy ]]; then
  [[ ${SR_ERASE_LAB:-} == "sr-emsi-$OS_PROJECT_ID" ]] || exit 2
  tf destroy -auto-approve -input=false
  if [[ $action == destroy ]]; then exit; fi
fi
if [[ $action != promote ]]; then
  tf apply -auto-approve -input=false
else
  [[ ${SR_APPROVE_PRODUCTION:-} == "$sha" ]] || exit 2
fi
ip=$(tf output -raw address)
server=$(tf output -raw server)
[[ $ip =~ ^[0-9.]+$ ]] || exit 1
scratch=$(mktemp -d)
export KUBECONFIG="$scratch/config"
cleanup() {
  ssh -S "$scratch/control" -O exit "ubuntu@$ip" 2>/dev/null || true
  rm -f "$scratch/hosts" "$scratch/config" "$scratch/inventory" "$scratch/control"
  rmdir "$scratch" || true
}
trap cleanup EXIT
# Resolve the host key from the authenticated control plane, never from an unverified SSH session.
for attempt in {1..60}; do
  key=$(openstack console log show "$server" | sed -nE 's/.*SR_HOST (ssh-ed25519 [A-Za-z0-9+\/=]+).*/\1/p' | tail -1) || key=''
  [[ -n $key ]] && break
  sleep 5
done
[[ -n $key ]] || { echo 'No host key in the authenticated console'; exit 1; }
printf '%s %s\n' "$ip" "$key" > "$scratch/hosts"
opts=(-i "$SR_SSH_KEY" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$scratch/hosts")
if [[ $action != promote ]]; then
  printf '[lab]\n%s ansible_user=ubuntu\n' "$ip" > "$scratch/inventory"
  ANSIBLE_SSH_ARGS="-o StrictHostKeyChecking=yes -o UserKnownHostsFile=$scratch/hosts" \
    ansible-playbook -i "$scratch/inventory" --private-key "$SR_SSH_KEY" infra/ansible/site.yml
fi
ssh "${opts[@]}" -o ExitOnForwardFailure=yes -fNMS "$scratch/control" -L 127.0.0.1:16443:127.0.0.1:6443 "ubuntu@$ip"
ssh "${opts[@]}" -S "$scratch/control" "ubuntu@$ip" sudo cat /etc/rancher/k3s/k3s.yaml |
  sed 's|https://127.0.0.1:6443|https://127.0.0.1:16443|' > "$KUBECONFIG"
[[ $(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}') == https://127.0.0.1:16443 ]] || exit 1
mkdir -p infra/.lab
tag="sha-$sha"
health() {
  python3 infra/verify.py --host "$1.sr.test" --addr "$ip" --port 443 --revision "$tag" --ca "infra/.lab/$1-cloud.crt"
}
deploy() {
  local stage="$1"
  local -a secret=() settings=()
  if [[ -n ${GHCR_READ_TOKEN:-} ]]; then
    secret=(--private)
    settings=(--set pullSecret=ghcr)
  fi
  python3 infra/prepare.py "$stage" --context default --ca "infra/.lab/$stage-cloud.crt" "${secret[@]}"
  helm upgrade --install sr infra/chart -n "sr-$stage" --atomic --timeout 10m \
    --set registry=ghcr.io/zakariaeshabi --set imagePrefix=smartrecruitia- --set-string "tag=$tag" \
    --set "host=$stage.sr.test" --set "origin=https://$stage.sr.test" --set "monitoring=$2" "${settings[@]}"
  health "$stage"
}
if [[ $action == promote ]]; then
  health recette
  for svc in api web; do
    [[ $(kubectl -n sr-recette get deployment "$svc" -o jsonpath='{.spec.template.spec.containers[0].image}') == "ghcr.io/zakariaeshabi/smartrecruitia-$svc:$tag" ]] || exit 1
  done
  deploy production true
else
  deploy dev false
  deploy recette true
fi
