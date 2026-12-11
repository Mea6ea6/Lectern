#!/usr/bin/env bash
# One command for the whole setup:   bash install.sh
# It checks Docker and the ports, opens them in ufw (if it is used), starts everything and tests the result.
set -u
cd "$(dirname "$0")"
NAME="31-169-124-79.sslip.io"

say() { printf '\n== %s\n' "$*"; }
fail() { printf '\nSTOP: %s\n' "$*"; exit 1; }

say "1. Docker"
command -v docker >/dev/null || fail "Docker is not installed."
docker compose version >/dev/null 2>&1 || fail "The 'docker compose' command is missing (install the docker-compose-plugin)."

say "2. Ports (must be free)"
busy=$(sudo ss -tulpnH 2>/dev/null | awk '{print $5" "$7}' | grep -E ':(80|443|3478) ' || true)
if [ -n "$busy" ]; then
  echo "$busy"
  fail "Something already uses these ports (an old VPN?). Stop it, then run this again."
fi
echo "free"

say "3. Firewall (ufw, if it is on)"
if command -v ufw >/dev/null && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 3478/tcp && sudo ufw allow 3478/udp && sudo ufw allow 49160:49260/udp
else
  echo "ufw is not active: nothing to do (check the hosting panel's firewall yourself)"
fi

say "4. Start"
docker compose up -d || fail "docker compose failed."

say "5. Test (the first start fetches a certificate: up to 90 seconds)"
for i in $(seq 1 18); do
  if curl -fsS --max-time 5 "https://$NAME/" 2>/dev/null | grep -qi peerjs; then
    echo "OK: https://$NAME/ answers. The server is ready."
    exit 0
  fi
  sleep 5
done
echo "No answer yet. Show the output of:  docker compose logs --tail 50 caddy"
exit 1
