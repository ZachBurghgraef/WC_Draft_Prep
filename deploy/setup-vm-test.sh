#!/usr/bin/env bash
# Run setup-vm.sh twice in a clean Ubuntu 24.04 container with Oracle-style firewall rules, and
# check the result. systemctl is stubbed: a container has no systemd. Needs Docker.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

docker run --rm -i --cap-add NET_ADMIN -v "$root:/src:ro" \
  -e http_proxy -e https_proxy -e no_proxy ${SETUP_TEST_DOCKER_ARGS:-} \
  ubuntu:24.04 bash -s <<'TEST'
set -euo pipefail
printf '#!/bin/sh\necho "$@" >>/tmp/systemctl.log\n' >/usr/local/bin/systemctl
chmod +x /usr/local/bin/systemctl
apt-get update -q </dev/null >/dev/null
DEBIAN_FRONTEND=noninteractive apt-get install -yq git iptables </dev/null >/dev/null
git config --system --add safe.directory '*'
mkdir -p /etc/iptables
cat >/etc/iptables/rules.v4 <<'RULES'
*filter
:INPUT ACCEPT [0:0]
:FORWARD ACCEPT [0:0]
:OUTPUT ACCEPT [0:0]
-A INPUT -m state --state RELATED,ESTABLISHED -j ACCEPT
-A INPUT -p tcp -m state --state NEW -m tcp --dport 22 -j ACCEPT
-A INPUT -j REJECT --reject-with icmp-host-prohibited
-A FORWARD -j REJECT --reject-with icmp-host-prohibited
COMMIT
RULES
iptables-restore </etc/iptables/rules.v4

export WCD_REPO_URL=/src
bash /src/deploy/setup-vm.sh </dev/null
bash /src/deploy/setup-vm.sh </dev/null

ok() { echo "ok: $1"; }
fail() { echo "FAIL: $1" >&2; exit 1; }
order="$(grep '^-A INPUT' /etc/iptables/rules.v4 | grep -oE 'dport (22|80|443)|REJECT' | tr '\n' ' ')"
[[ "$order" == "dport 22 dport 80 dport 443 REJECT " ]] || fail "saved firewall rules: $order"
ok "80 and 443 are saved once each, before the reject"
iptables-restore --test </etc/iptables/rules.v4 || fail "saved rules don't load"
for port in 80 443; do
  [[ "$(iptables -S INPUT | grep -c -- "--dport $port ")" == 1 ]] || fail "live rule for $port"
done
ok "80 and 443 are open now, once each"
id -nG deploy | grep -qw docker || fail "deploy can't use Docker"
runuser -u deploy -- git -C /home/deploy/WC_Draft_Prep rev-parse HEAD >/dev/null || fail "no repo"
ok "deploy user has Docker and the repo"
docker compose version >/dev/null || fail "no Compose plugin"
docker buildx version >/dev/null || fail "no buildx plugin"
ok "Compose and buildx are installed"
conf="$(apt-config dump)"
grep -q 'Periodic::Unattended-Upgrade "1"' <<<"$conf" || fail "updates are off"
grep -q 'Package-Blacklist:: "containerd' <<<"$conf" || fail "Docker isn't held back"
ok "security updates are on, Docker held back"
grep -q 'enable --now docker' /tmp/systemctl.log || fail "Docker isn't enabled on boot"
ok "Docker starts on boot"
echo "VM setup test passed"
TEST
