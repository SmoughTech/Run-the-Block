#!/bin/bash
# Turns a fresh Ubuntu 24.04 server into a Run the Block server on port 80.
# Vultr: paste this whole file as a Startup Script (type Boot) when you deploy the server,
# or run it later as root. Running it again is safe. The log is /var/log/rtb-setup.log
set -euo pipefail
exec > >(tee -a /var/log/rtb-setup.log) 2>&1
REPO=https://github.com/SmoughTech/Run-the-Block.git
NODE=v26.15.1
export DEBIAN_FRONTEND=noninteractive HOME=/root

apt-get -o DPkg::Lock::Timeout=300 update
apt-get -o DPkg::Lock::Timeout=300 install -y git curl xz-utils ufw unattended-upgrades

# Node.js from nodejs.org, checked against its published fingerprint
if [ "$(/opt/node/bin/node -v 2>/dev/null || true)" != "$NODE" ]; then
  case "$(uname -m)" in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) echo "Unsupported processor"; exit 1 ;; esac
  file="node-$NODE-linux-$arch.tar.xz"; tmp=$(mktemp -d); cd "$tmp"
  curl -fsSLO --retry 5 "https://nodejs.org/dist/$NODE/$file"
  curl -fsSL --retry 5 "https://nodejs.org/dist/$NODE/SHASUMS256.txt" | grep " $file\$" | sha256sum -c -
  rm -rf /opt/node; mkdir /opt/node; tar -xJf "$file" -C /opt/node --strip-components=1; cd /; rm -rf "$tmp"
fi

id rtb >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin rtb
[ -d /opt/rtb/.git ] || git clone --depth 1 "$REPO" /opt/rtb
cd /opt/rtb; PATH=/opt/node/bin:$PATH npm ci --omit=dev --ignore-scripts --no-audit --no-fund

cat > /etc/systemd/system/rtb.service <<'UNIT'
[Unit]
Description=Run the Block game server
After=network-online.target
Wants=network-online.target
[Service]
ExecStart=/opt/node/bin/node server/index.js
WorkingDirectory=/opt/rtb
Environment=PORT=80 DATA_DIR=/var/lib/rtb NODE_ENV=production
User=rtb
StateDirectory=rtb
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
LimitNOFILE=65536
Restart=always
RestartSec=2
[Install]
WantedBy=multi-user.target
UNIT

# Once a minute: if a new release has been pushed, install it and restart. Other pushes are ignored.
cat > /usr/local/bin/rtb-update <<'UPDATE'
#!/bin/bash
set -euo pipefail
cd /opt/rtb; export HOME=/root PATH=/opt/node/bin:$PATH
version() { git show "$1:release/latest.json" 2>/dev/null | sed -n 's/^  "version": "\(.*\)",$/\1/p'; }
git fetch -q --depth 1 origin main
new=$(version FETCH_HEAD); old=$(cat /opt/rtb.version 2>/dev/null || true)
[ -n "$new" ] && [ "$new" != "$old" ] || exit 0
git reset -q --hard FETCH_HEAD; npm ci --omit=dev --ignore-scripts --no-audit --no-fund
systemctl restart rtb; echo "$new" > /opt/rtb.version; echo "Now running version $new"
UPDATE
chmod 755 /usr/local/bin/rtb-update
printf '[Unit]\nDescription=Update Run the Block\n[Service]\nType=oneshot\nExecStart=/usr/local/bin/rtb-update\n' > /etc/systemd/system/rtb-update.service
printf '[Unit]\nDescription=Look for a new Run the Block release\n[Timer]\nOnBootSec=1min\nOnUnitActiveSec=1min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/rtb-update.timer

ufw allow 22/tcp; ufw allow 80/tcp; ufw --force enable
systemctl daemon-reload; systemctl enable --now rtb; systemctl enable --now rtb-update.timer
for i in $(seq 20); do curl -fs http://localhost/health && { echo; echo "Run the Block is up."; exit 0; }; sleep 1; done
echo "The server did not answer. See: journalctl -u rtb"; exit 1
