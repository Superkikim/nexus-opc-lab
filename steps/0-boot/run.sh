# Boot the lab host on the USB key, look at it, and confirm the installation.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

usb_key="$step_folder/files/usb-key"

# What the page that follows the run says of the start of the lab host.
# Arguments: "you" if it is your turn, "" otherwise, a title, then what to do.
boot_stage() {
    event wait you "$1" title "$2" message "$3"
}

waits_for_boot="Waiting for the lab host to start on the USB key"
boot_menu="choose the USB key in the boot menu of the lab host"

# What tells one start of the installed lab host from another: nothing if it does
# not answer.
boot_id() {
    local address="$installed_address"
    on_lab_host "$lab_ssh" "$ADMIN_USER" cat /proc/sys/kernel/random/boot_id 2>/dev/null || true
}

find_key() {
    "$usb_key" find "$lab_ssh" "$ADMIN_USER" "$installed_address" "$usb_keys_dir" 2>/dev/null
}

# Restart the installed lab host on the lab's USB key, to redeploy it: at once
# if the key is in it, and you agree. Sets put_key if it is still to put in.
restart_on_key() {
    local found device size label
    if found="$(find_key)"; then
        read -r device size label <<<"$found"
        ask "no choice made." restart "$device" "$size" "$label" "$work_dir/restart"
        if [ "$(cat "$work_dir/restart")" = yes ]; then
            restart_lab_host "$device"
        fi
        return 0
    fi
    put_key=1
    printf '\nPut the USB key in the lab host: it then restarts on it by itself.\n'
}

# Argument: the key's disk.
restart_lab_host() {
    if "$usb_key" restart "$lab_ssh" "$ADMIN_USER" "$installed_address" "$1"; then
        restarted=1
        printf '\nThe lab host restarts on the USB key: leave the key in it. It first stops its\nvirtual machines, which takes a few minutes.\n'
    else
        printf '\nThe lab host cannot be restarted from here: %s.\n' "$boot_menu"
    fi
}

# Follow the lab host until it has started on the USB key: nexus-seed writes it in
# $booted_file. Restart it when the key is put in, if put_key is set. If it starts
# on its installed system instead, say so and what to do.
# Argument: the boot_id of its installed system before that, if it has one.
follow_boot() {
    local known="$1" making="" now found
    [ "$command" != create ] || making=1
    until [ -f "$booted_file" ]; do
        sleep 2
        # nexus-seed writes the checksum of a key once it is ready to use.
        if [ -n "$making" ] && ls "$DATA_DIR"/checksums/* >/dev/null 2>&1; then
            making=""
            announce_wait
        fi
        [ -n "$installed_address" ] || continue
        if [ -n "$put_key" ] && found="$(find_key)"; then
            put_key=""
            restart_lab_host "${found%% *}"
            announce_wait
        fi
        now="$(boot_id)"
        if [ -z "$now" ] || [ "$now" = "$known" ]; then
            continue
        fi
        # Without an answer before, nothing says that this start is a new one.
        [ -z "$known" ] || started_without_key
        known="$now"
    done
    boot_stage you "The lab host has started: type your code on its screen" \
        "The code is in your authenticator app: \"nexus-seed: $(python3 -c 'import json, sys
print(json.load(open(sys.argv[1]))["seed_id"])' "$booted_file")\"."
}

# Say on the page what is waited for. The terminal has nothing to ask until then: the
# USB key is made, if it was to make.
announce_wait() {
    if [ -n "$restarted" ]; then
        boot_stage "" "$waits_for_boot" "It restarts by itself, which takes a few minutes: leave the key in it. If it does not start on the key, $boot_menu."
    elif [ -n "$put_key" ]; then
        boot_stage you "$waits_for_boot" "Put the USB key in the lab host: it then restarts on it by itself."
    else
        boot_stage you "$waits_for_boot" "Start the lab host with the USB key in it. If it does not start on the key, $boot_menu."
    fi
    show_live_page
}

# The lab host started again, on its SSDs.
started_without_key() {
    local title="The lab host started on its installed system, not on the USB key" todo
    if find_key >/dev/null; then
        todo="The key is in it, but its firmware did not start on it. Restart the lab host, and $boot_menu."
    else
        put_key=1
        restarted=""
        todo="It does not see the key. Unplug the key and plug it in again, in another port if you can: the lab host then restarts on it by itself. If it comes back to its installed system again, restart it and $boot_menu."
    fi
    printf '\n⚠️  %s.\n%s\n\n' "$title" "$todo"
    boot_stage you "$title" "$todo"
}

if [ "$state" != booted ]; then
    put_key=""      # set while the key is to put in the installed lab host
    restarted=""    # set once deploy restarted the lab host on the key
    # Left by a run that was killed.
    rm -f "$booted_file"
    # Create a USB key the first time only, then use the keys already created.
    command=create
    if ls "$usb_keys_dir"/*.json >/dev/null 2>&1; then
        command=receiver
    fi
    installed_boot=""
    if [ -n "$installed_address" ]; then
        installed_boot="$(boot_id)"
        restart_on_key
    fi
    event ask message "Start the lab host on the USB key, and approve it with the code of your authenticator app."
    if [ "$command" = create ]; then
        boot_stage you "Your turn: make the USB key" "Follow the terminal, then start the lab host on the key."
    else
        announce_wait
    fi
    follow_boot "$installed_boot" &
    boot_follower=$!
    nexus-seed/nexus-seed "$command" --once --data-dir "$DATA_DIR"
    stop_boot_follower
    event answer message "The lab host is started on the USB key, and approved."
fi
address="$(approved_address)"

# The lab host opens SSH a few seconds after its approval.
wait_for_lab_host "$seed_ssh" "$SEED_USER" "$SSH_TIMEOUT" sudo -n true

printf 'Checking the lab host...\n'
"$step_folder/files/lab-host-report" "$approved_file" "$seed_ssh" "$DATA_DIR/lab-host-report.md" "$SSD_GB" "$MIN_SSD_GB" "$MIN_HDDS" "$health_file"

# The last chance to read the report: installing Debian erases the disks.
ask "not confirmed." install
playbook_as "$seed_ssh" "$SEED_USER" confirm.yml
# An address: a lab was installed.
previous_lab=""
if [ -f "$address_file" ]; then
    previous_lab=previous-lab
fi
# shellcheck disable=SC2086 # no argument if it is empty
ask "not confirmed." disks "$survey_file" "$confirmed_file" $previous_lab
# If the lab host was on the USB key from the start, nothing showed it before.
show_live_page
if [ -n "$previous_lab" ]; then
    forget_lab
fi
