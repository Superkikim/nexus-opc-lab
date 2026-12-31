# Install Debian, then Proxmox VE, on the lab host.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

if [ "$state" != installed ]; then
    playbook_as "$seed_ssh" "$SEED_USER" debian.yml
    printf '\nThe lab host restarts on Debian. This takes a few minutes.\n'
    address="$(cat "$address_file")"
    wait_for_lab_host "$lab_ssh" root "$RESTART_TIMEOUT" test -f /etc/debian_version
fi

# From now on, the administration account runs everything.
printf '\nChecking whether %s can already log in to the lab host...\n' "$ADMIN_USER"
if ! on_lab_host "$lab_ssh" "$ADMIN_USER" sudo -n true 2>/dev/null; then
    playbook_as "$lab_ssh" root admin.yml
    on_lab_host "$lab_ssh" "$ADMIN_USER" sudo -n true || die "$ADMIN_USER cannot connect to $address."
fi

# The lab host restarts if its network changes.
playbook network.yml
address="$(cat "$address_file")"
wait_for_lab_host "$lab_ssh" "$ADMIN_USER" "$RESTART_TIMEOUT" test ! -e "$RESTART_MARK"
remember_mac

# The lab host restarts after Proxmox VE is installed.
playbook proxmox.yml
wait_for_lab_host "$lab_ssh" "$ADMIN_USER" "$RESTART_TIMEOUT" test ! -e "$RESTART_MARK"
playbook hardening.yml
