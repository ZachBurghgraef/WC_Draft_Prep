#!/usr/bin/env bash
# One-time setup of the Oracle VM (Ubuntu 24.04). Safe to run again. On the VM:
#   curl -fsSLO https://raw.githubusercontent.com/ZachBurghgraef/WC_Draft_Prep/main/deploy/setup-vm.sh
#   sudo bash setup-vm.sh
# Installs Docker, opens ports 80 and 443 in the VM's own firewall, turns on security updates,
# and makes a `deploy` user with a copy of the repo. It starts nothing and handles no secrets.
set -euo pipefail

repo_url="${WCD_REPO_URL:-https://github.com/ZachBurghgraef/WC_Draft_Prep.git}"
repo_dir=/home/deploy/WC_Draft_Prep
rules_file=/etc/iptables/rules.v4

[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo bash $0" >&2; exit 1; }

echo "==> Packages: Docker, Compose, git, automatic updates"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq docker.io docker-buildx docker-compose-v2 git unattended-upgrades

echo "==> Automatic security updates"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF
# Updating Docker restarts it, which ends live Battles, so do that by hand between Matches:
#   sudo apt-get update && sudo apt-get install --only-upgrade docker.io containerd runc
cat >/etc/apt/apt.conf.d/52wcd-unattended-upgrades <<'CONF'
Unattended-Upgrade::Package-Blacklist { "docker.io$"; "containerd$"; "runc$"; };
Unattended-Upgrade::Automatic-Reboot "false";
CONF

# Oracle's Ubuntu images reject everything but SSH, whatever the cloud security list says.
# Edit the saved rules directly: `netfilter-persistent save` would also save Docker's own rules.
if [[ -f "$rules_file" ]]; then
  echo "==> Firewall: open ports 80 and 443"
  for port in 80 443; do
    rule="INPUT -p tcp -m tcp --dport $port -j ACCEPT"
    if ! grep -qxF -- "-A $rule" "$rules_file"; then
      grep -q '^-A INPUT .*-j REJECT' "$rules_file" ||
        { echo "No INPUT REJECT rule in $rules_file; open port $port by hand" >&2; exit 1; }
      sed -i "0,/^-A INPUT .*-j REJECT/s//-A $rule\n&/" "$rules_file"
    fi
    # shellcheck disable=SC2086 # the rule is meant to split into words
    iptables -C $rule 2>/dev/null || iptables -I $rule
  done
fi

echo "==> Docker on boot"
systemctl enable --now docker

echo "==> deploy user and repo"
id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy # as powerful as root on this machine
[[ -d "$repo_dir/.git" ]] || runuser -u deploy -- git clone "$repo_url" "$repo_dir"

cat <<DONE

Done. Nothing is running yet. Next, as the deploy user:
  sudo -iu deploy
  cd WC_Draft_Prep
  cp deploy/.env.example deploy/.env && chmod 600 deploy/.env   # then fill it in
Starting the stack puts the Battle Server on the internet; deploy/README.md says who can get in.
DONE
