# Lectern helper server (for "From phone")

Without this server, "From phone" uses the free public PeerJS Cloud. That works almost everywhere, but some networks block it,
and some Wi-Fi does not let a phone talk to the screen directly. This server fixes both. The program tries it **first** and falls back
to PeerJS Cloud, so nothing breaks if this server is off.

Nothing here is needed to *use* Lectern. The files never pass through this server in readable form.

## What you need
- A small Linux server with a public address (here: 31.169.124.79) and Docker with the `docker compose` command.
- Free ports: **80, 443** (https), **3478** (TCP and UDP) and **49160–49260** (UDP) for the relay.
  Check what is taken: `sudo ss -tulpn | grep -E ':(80|443|3478) '` — if something old (an old VPN, for example) uses them, stop it first.
- Allow the same ports in the firewall of the server and of the hosting panel.

## Install (about 5 minutes)
**Short way:** copy this folder to the server and run `bash install.sh`. It checks Docker and the ports, opens ufw, starts everything and tests it. The steps below are the same thing by hand.

1. Copy this `server` folder to the machine: `scp -r server user@31.169.124.79:~/lectern-server`
2. On the machine: `cd ~/lectern-server && docker compose up -d`
3. Wait a minute (the first start gets the https certificate), then open <https://31-169-124-79.sslip.io/> in a browser.
   It should show a small JSON like `{"name":"PeerJS Server", ...}`. That is it.
4. Check the relay: <https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/> → add
   `turn:31.169.124.79:3478` with user `lectern` and the password from `docker-compose.yml` → "Gather candidates": a line with type **relay** must appear.

## Safety
- Use an SSH **key** to log in and turn off password login. Never post the root password anywhere.
- The TURN password is inside the public page (`app/modules/net.js`), so anyone could borrow the relay. The limits in `docker-compose.yml`
  (sessions, speed) keep that harmless. To change the password: edit it in `docker-compose.yml` and in `net.js`, then `docker compose up -d`.
- Updating: `docker compose pull && docker compose up -d`.

## If the free name does not work
sslip.io sometimes hits the certificate service's limits. Then take any free name (for example from duckdns.org), point it at the server,
and replace the name in `Caddyfile` and in `app/modules/net.js` (`host`).
