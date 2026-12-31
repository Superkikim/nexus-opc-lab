# Turn the lab on, off, or both. See docs/power.md.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

waking=""    # the network card to wake, while the lab host is waited for

# Stop if no lab is installed. Sets address.
need_lab() {
    [ -f "$address_file" ] || die "no lab is installed. Install it with ./nol deploy."
    address="$(cat "$address_file")"
}

lab_host_answers() {
    say_looking
    on_lab_host "$lab_ssh" "$ADMIN_USER" true 2>/dev/null
}

# Keep the address of the lab host's network card, which turns it on: the one of the
# card itself, not of the bridge it is in. Without it, the lab host still works.
remember_mac() {
    local mac
    # shellcheck disable=SC2016 # for the shell of the lab host
    mac="$(on_lab_host "$lab_ssh" "$ADMIN_USER" 'way=$(ip -4 route show default | cut -d " " -f 5 | head -n 1)
for card in $(ls "/sys/class/net/$way/brif" 2>/dev/null) "$way"; do
    if [ -e "/sys/class/net/$card/device" ]; then cat "/sys/class/net/$card/address"; break; fi
done' 2>/dev/null)" || return 0
    if [ -n "$mac" ]; then
        printf '%s\n' "$mac" >"$mac_file"
    fi
}

# Turn the lab host on, and wait until it accepts a login. If Debian was just
# installed, only root can connect.
wake_lab_host() {
    local user="$ADMIN_USER"
    if [ -s "$mac_file" ]; then
        waking="$(cat "$mac_file")"
        printf '\nTurning the lab host on, through the network. If it stays off, press its power\nbutton: Wake on LAN may be off in its firmware.\n'
    else
        printf '\nThe lab host is off, and its network card is not known yet: press its power button.\n'
    fi
    if ! grep -q '"done": \[0, 1' "$steps_file" 2>/dev/null; then
        user=root
    fi
    wait_for_lab_host "$lab_ssh" "$user" "$RESTART_TIMEOUT" true
    waking=""
}

# Once the lab host answers, follow the rest of the lab.
follow_start() {
    remember_mac
    printf '\nThe lab host answers. What runs on it starts: allow about ten minutes.\n'
    scripts/follow start "$START_TIMEOUT" || exit $?
}

# Before deploy changes a lab host that has just started: Proxmox VE is still turning the
# virtual machines on, in their order, which OpenTofu would not keep. What does not
# start does not stop deploy, which may repair it.
wait_for_lab() {
    local uptime status=0
    uptime="$(on_lab_host "$lab_ssh" "$ADMIN_USER" cut -d . -f 1 /proc/uptime 2>/dev/null)" || return 0
    if [ "${uptime:-0}" -lt "$START_LASTS" ] && [ -f "$vms_file" ]; then
        printf '\nThe lab host started %s min ago. What runs on it may still be starting: nol waits\nuntil it is ready, before it changes anything.\n' "$((uptime / 60))"
        scripts/follow start "$START_TIMEOUT" || status=$?
        [ "$status" -lt 128 ] || exit "$status"
        [ "$status" = 0 ] || printf '\nnol goes on all the same: it may repair what did not start.\n'
    fi
}

wake_lab() {
    need_lab
    if lab_host_answers; then
        printf 'It is already on.\n'
    else
        wake_lab_host
    fi
    follow_start
}

# Before the lab host stops: nothing else works on the lab, and it answers.
prepare_stop() {
    need_lab
    take_lock
    lab_host_answers ||
        die "the lab host at $address does not answer: it is off already, or this computer does not reach it."
    remember_mac
}

# Ask the lab host to stop or to restart. Argument: poweroff or reboot.
ask_systemd() {
    on_lab_host "$lab_ssh" "$ADMIN_USER" sudo -n systemctl "$1" --no-block || die "the lab host refuses to stop."
}

shut_lab_down() {
    prepare_stop
    printf '\nThe lab stops: the instances, the virtual machines, then the lab host.\n'
    ask_systemd poweroff
    scripts/follow stop "$STOP_TIMEOUT" || exit $?
    printf '\nThe lab host has left the network: it turns off within seconds.\nTurn it on again with ./nol wake.\n'
}

restart_lab() {
    local before
    prepare_stop
    before="$(boot_id)"
    printf '\nThe lab stops, then the lab host restarts.\n'
    ask_systemd reboot
    scripts/follow stop "$STOP_TIMEOUT" "$before" || exit $?
    wait_for_lab_host "$lab_ssh" "$ADMIN_USER" "$RESTART_TIMEOUT" true
    follow_start
}
