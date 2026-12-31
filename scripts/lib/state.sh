# The state of the lab: what is installed, and what to do with it.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# The address of the lab host, once booted on the USB key and approved.
approved_address() {
    python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["address"])' "$approved_file"
}

# Remember an option for the next runs, and show its current value.
# Arguments: option, value (empty if not given this time).
remember() {
    local file="$options_dir/$1"
    if [ -n "$2" ]; then
        mkdir -p "$options_dir"
        printf '%s\n' "$2" >"$file"
    fi
    if [ -f "$file" ]; then
        cat "$file"
    fi
}

# Forget the lab installed before, once its erasure is confirmed. What stays: the
# USB key, which the lab host runs on at that moment, the options, its network card and
# the logs.
forget_lab() {
    rm -rf "$address_file" "$steps_file" "$ssh_dir" "$tofu_dir" "$openstack_dir" "$kubernetes_dir" \
        "$services_file" "$vault_file" "$vault_store"
    prepare_ssh
    say_how_to_go_on
}

# Where the lab host stands. Sets state: installed, booted (on the USB key) or
# empty; address; and current, the name of an installed lab host.
find_state() {
    state=""
    if [ -f "$address_file" ]; then
        address="$(cat "$address_file")"
        say_looking
        # If Debian was just installed, only root can connect.
        if current="$(on_lab_host "$lab_ssh" "$ADMIN_USER" hostname 2>/dev/null ||
            on_lab_host "$lab_ssh" root hostname 2>/dev/null)"; then
            state=installed
            printf 'It is on.\n'
            return 0
        fi
        printf 'It does not answer.\n'
    fi
    if [ -f "$approved_file" ]; then
        address="$(approved_address)"
        printf '\nLooking for a lab host booted on the USB key, at %s...\n' "$address"
        if on_lab_host "$seed_ssh" "$SEED_USER" sudo -n true 2>/dev/null; then
            state=booted
            printf 'The lab host is already booted on the USB key.\n'
        else
            printf 'There is none.\n'
        fi
    fi
}

# Stop if the code would install other versions over those of the installed lab: see
# scripts/versions.
check_versions() {
    local changed
    if [ "$state" = installed ] &&
        ! changed="$("$venv/bin/python" scripts/versions "$steps_file" check "${step_folders[@]}")"; then
        die "nol does not upgrade an installed lab. This one has: ${changed:-versions that cannot be read}. Nothing was changed. Use the code that installed it again, or erase it with ./nol reinstall: see \"Update the lab\" in docs/workflow.md."
    fi
}

# Before anything starts: stop if there is no lab to erase, or nobody to confirm it.
# A key can be lost before the end of the first installation: a new one is then made.
check_reinstall() {
    if [ ! -f "$address_file" ] && { [ -z "$new_seed" ] || ! ls "$usb_keys_dir"/*.json >/dev/null 2>&1; }; then
        die "no lab is installed. Install it with ./nol deploy."
    fi
    [ -t 0 ] || [ -n "$erase" ] || die "without a terminal to confirm, reinstall needs --erase: the disks are erased."
    [ -t 0 ] || [ -z "$new_seed" ] || die "--new-seed needs a terminal, to choose the USB key and show its QR code."
}

# Say what deploy is about to do, from what it found.
say_plan() {
    local stopped
    if [ "$state" = booted ]; then
        printf '\nnol installs the lab on it.\n'
    elif [ ! -f "$address_file" ]; then
        printf '\nNo lab is installed: nol installs one.\n'
    else
        stopped="$(python3 scripts/lab.py stopped)"
        printf '\n%s\n' "${stopped:-The lab is installed: nol applies your changes to it. Nothing is erased.}"
        [ -z "$stopped" ] || printf 'nol goes on from there.\n'
        [ -n "$state" ] || printf 'First, it turns the lab host on, and waits until everything is ready.\n'
    fi
}

# Find the lab to work on. Sets state: installed to go on with the installed lab,
# anything else to install the lab host; and installed_address, set to restart an
# installed lab host on the USB key.
# deploy never installs again by surprise: a lab that is installed is only erased if
# you asked to reinstall it, and typed ERASE.
find_lab() {
    installed_address=""
    find_state
    if [ "$command" = reinstall ]; then
        [ "$state" != installed ] || installed_address="$address"
        if [ -n "$new_seed" ]; then
            revoke_keys
            state=""
        elif [ "$state" != booted ]; then
            state=""
        fi
        return 0
    fi
    say_plan
    if [ -f "$address_file" ]; then
        if [ -z "$state" ]; then
            address="$(cat "$address_file")"
            wake_lab_host
            # It was just waited for: nothing more to say.
            find_state >/dev/null
        fi
        [ -n "$state" ] || die "the lab host at $address does not answer."
        if [ "$state" = installed ] && [ -n "$name" ] && [ "$name" != "$current" ]; then
            die "the lab host is already installed as $current: --name only works with a new installation."
        fi
        [ "$state" != installed ] || wait_for_lab
    fi
}

# The USB keys made before are no longer accepted.
revoke_keys() {
    local file
    for file in "$usb_keys_dir"/*.json; do
        if [ -f "$file" ]; then
            printf '\nThe current USB key stops working: remove "nexus-seed: %s" from your\nauthenticator app.\n' "$(basename "$file" .json)"
        fi
    done
    rm -rf "$DATA_DIR/receiver" "$DATA_DIR/controller" "$DATA_DIR/checksums"
}
