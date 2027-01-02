#!/usr/bin/env bash
# Run with sudo on the dedicated Ubuntu node created by main.tf.
set -euo pipefail
umask 022
cd /opt/smartrecruit
export DEBIAN_FRONTEND=noninteractive
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
export PATH=/usr/local/bin:$PATH
cloud-init status --wait || test "$?" = 2
apt-get -o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 update -qq
apt-get -o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 install -y -qq --no-install-recommends ansible-core nginx certbot ca-certificates curl openssl
if test -f /etc/nginx/sites-enabled/default && test -L /etc/nginx/sites-enabled/default; then
  unlink /etc/nginx/sites-enabled/default
fi
mkdir -p /etc/rancher/k3s /var/lib/rancher/k3s/server/manifests
cat > /etc/rancher/k3s/config.yaml <<'YAML'
disable:
  - servicelb
write-kubeconfig-mode: "0600"
YAML
cat > /var/lib/rancher/k3s/server/manifests/sr-traefik.yaml <<'YAML'
apiVersion: helm.cattle.io/v1
kind: HelmChartConfig
metadata:
  name: traefik
  namespace: kube-system
spec:
  valuesContent: |-
    service:
      type: ClusterIP
YAML
if ! command -v helm >/dev/null; then
  work=$(mktemp -d)
  curl -fsSL --retry 4 https://get.helm.sh/helm-v3.18.6-linux-amd64.tar.gz -o "$work/helm.tgz"
  echo "3f43c0aa57243852dd542493a0f54f1396c0bc8ec7296bbb2c01e802010819ce  $work/helm.tgz" | sha256sum -c -
  tar -xzf "$work/helm.tgz" -C "$work" linux-amd64/helm
  install -m 0755 "$work/linux-amd64/helm" /usr/local/bin/helm
fi
printf '[lab]\nlocalhost ansible_connection=local ansible_python_interpreter=/usr/bin/python3\n' > local.ini
ansible-playbook -i local.ini infra/ansible/site.yml
if ! command -v kubectl >/dev/null; then ln -s /usr/local/bin/k3s /usr/local/bin/kubectl; fi
kubectl wait --for=condition=Ready nodes --all --timeout=150s
kubectl -n kube-system rollout status deploy/traefik --timeout=180s
kubectl -n kube-system get svc traefik
install -m 0700 -d /var/lib/sr-demo
