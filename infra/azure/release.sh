#!/usr/bin/env bash
# Azure standalone, single-node demonstration. No credentials in configuration or arguments.
set -euo pipefail
umask 077
cd /opt/smartrecruit
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
export PATH=/usr/local/bin:$PATH
stage=${1:?dev, recette, prepare-production or production}
rev=${2:?expected commit}
fqdn=${3:?Azure DNS}
[[ $rev =~ ^[0-9a-f]{40}$ && $fqdn =~ ^[a-z0-9-]+\.[a-z]+\.cloudapp\.azure\.com$ ]]
[[ $(kubectl config current-context) == default ]]
tag="sha-$rev"
vault=/var/lib/sr-demo
endpoint=$(kubectl -n kube-system get svc traefik -o jsonpath='{.spec.clusterIP}')
[[ $endpoint =~ ^10\.[0-9.]+$ ]]
probe(){
  python3 infra/verify.py --addr "$endpoint" --port 443 --host "$1.sr.test" --ca "$vault/$1.crt" --revision "$tag" --count 5
}
demo=true
monitor=false
origin="https://$stage.sr.test"
case "$stage" in
  # Share the single student VM without scaling all three JVMs to three pods at boot.
  dev) max=1 ;;
  recette) monitor=true; max=2 ;;
  prepare-production|production)
    probe recette
    for svc in api web; do
      img=$(kubectl -n sr-recette get deploy "$svc" -o jsonpath='{.spec.template.spec.containers[0].image}')
      [[ $img == "ghcr.io/zakariaeshabi/smartrecruitia-$svc:$tag" ]]
    done
    if [[ $stage == prepare-production ]]; then
      python3 infra/prepare.py production --context default --ca "$vault/production.crt"
      exit 0
    fi
    [[ ${SR_APPROVE_PRODUCTION:-} == "$rev" ]]
    kubectl -n sr-production get secret runtime -o json | python3 -c 'import sys,json; d=json.load(sys.stdin)["data"];sys.exit(not all(d.get(k) for k in ("SMTP_USER","SMTP_PASSWORD","SMTP_FROM","OPENAI_API_KEY")))'
    max=3
    demo=false
    monitor=true
    origin="https://$fqdn" ;;
  *) exit 2 ;;
esac
ns=sr-$stage
python3 infra/prepare.py "$stage" --context default --ca "$vault/$stage.crt"
helm upgrade --install sr infra/chart -n "$ns" --atomic --timeout 12m --history-max 5 \
  --set registry=ghcr.io/zakariaeshabi --set imagePrefix=smartrecruitia- --set-string "tag=$tag" \
  --set-string "host=$stage.sr.test,origin=$origin,apiCpu=160m" --set "monitoring=$monitor,demoMail=$demo,maxReplicas=$max"
kubectl -n "$ns" rollout status deploy/api --timeout=240s
for n in {1..24}; do if probe "$stage"; then break; fi; sleep 5; done
probe "$stage"
kubectl -n "$ns" exec deploy/db -- psql -X -U smartrecruit -d smartrecruit -Atc "SELECT count(*) FROM smartrecruit_schema_history WHERE success AND version IN ('1','2','3','4')" | grep -qx 4
echo "$stage: migrations V1-V4 OK"
kubectl -n "$ns" get pods,hpa,pvc
