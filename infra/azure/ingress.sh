#!/usr/bin/env bash
# Only the production application is exposed. Dashboard, mail, cluster and database stay private.
set -euo pipefail
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
export PATH=/usr/local/bin:$PATH
host=${1:?fqdn}
[[ $host =~ ^[a-z0-9-]+\.[a-z]+\.cloudapp\.azure\.com$ ]]
endpoint=$(kubectl -n kube-system get svc traefik -o jsonpath='{.spec.clusterIP}')
[[ $endpoint =~ ^10\.[0-9.]+$ ]]
mkdir -p /var/www/acme
cat >/etc/nginx/sites-available/sr <<EOF
server {
  listen 80 default_server;
  server_name $host;
  server_tokens off;
  access_log off;
  location ^~ /.well-known/acme-challenge/ { root /var/www/acme; }
  location / { return 308 https://$host\$request_uri; }
}
EOF
ln -sfn /etc/nginx/sites-available/sr /etc/nginx/sites-enabled/sr
if ! test -s "/etc/letsencrypt/live/$host/fullchain.pem"; then
  nginx -t
  systemctl enable --now nginx
  systemctl reload nginx
  certbot certonly --webroot -w /var/www/acme --non-interactive --agree-tos --register-unsafely-without-email -d "$host"
fi
install -d /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nnginx -t && systemctl reload nginx\n' >/etc/letsencrypt/renewal-hooks/deploy/reload-sr
chmod 750 /etc/letsencrypt/renewal-hooks/deploy/reload-sr
cat >>/etc/nginx/sites-available/sr <<EOF
limit_req_zone \$binary_remote_addr zone=sr_auth:5m rate=10r/m;
limit_req_zone \$binary_remote_addr zone=sr_api:5m rate=6r/s;
server {
  listen 443 ssl default_server;
  server_name $host;
  if (\$host != "$host") { return 444; }
  ssl_certificate /etc/letsencrypt/live/$host/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/$host/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  server_tokens off;
  access_log off;
  proxy_hide_header Strict-Transport-Security;
  proxy_hide_header X-Frame-Options;
  proxy_hide_header X-Content-Type-Options;
  add_header Strict-Transport-Security "max-age=31536000" always;
  add_header X-Frame-Options DENY always;
  add_header X-Content-Type-Options nosniff always;
  limit_req_status 429;
  client_max_body_size 11m;
  proxy_read_timeout 85s;
  proxy_set_header Host production.sr.test;
  proxy_set_header X-Forwarded-Host $host;
  proxy_set_header X-Forwarded-For \$remote_addr;
  proxy_set_header X-Forwarded-Proto https;
  proxy_ssl_server_name on;
  proxy_ssl_name production.sr.test;
  proxy_ssl_trusted_certificate /var/lib/sr-demo/production.crt;
  proxy_ssl_verify on;
  location ~ ^/api/auth/ { limit_req zone=sr_auth burst=12 nodelay; proxy_pass https://$endpoint; }
  location /api/ { limit_req zone=sr_api burst=50 nodelay; proxy_pass https://$endpoint; }
  location / { proxy_pass https://$endpoint; }
}
EOF
nginx -t
systemctl reload nginx
systemctl enable --now certbot.timer
curl -fsS --resolve "$host:443:127.0.0.1" "https://$host/api/health"
