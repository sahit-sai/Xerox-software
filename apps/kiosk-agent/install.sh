#!/usr/bin/env bash
# Installs the PrintQ agent on Raspberry Pi OS. Run from this folder: sudo ./install.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }

apt-get update
apt-get install -y python3-venv python3-dev libcups2-dev cups gcc

id printq >/dev/null 2>&1 || useradd --system --no-create-home --groups lpadmin printq
install -d -m 755 /opt/printq
install -m 644 agent.py /opt/printq/agent.py
python3 -m venv /opt/printq/venv
/opt/printq/venv/bin/pip install --quiet -r requirements.txt

install -d -m 750 -o root -g printq /etc/printq
if [ ! -f /etc/printq/agent.env ]; then
  install -m 640 -o root -g printq agent.env.example /etc/printq/agent.env
  echo "Edit /etc/printq/agent.env with your kiosk code and device key, then run:"
  echo "  sudo systemctl restart printq-agent"
fi

install -m 644 printq-agent.service /etc/systemd/system/printq-agent.service
systemctl daemon-reload
systemctl enable --now printq-agent
echo "Installed. Logs: journalctl -u printq-agent -f"
