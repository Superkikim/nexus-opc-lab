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
# USB key, which the lab host runs on at that moment, the options and the logs.
forget_lab() {
    rm -rf "$address_file" "$steps_file" "$ssh_dir" "$tofu_dir" "$openstack_dir" "$kubernetes_dir" \
        "$services_file" "$vault_file" "$vault_store"
    prepare_ssh
}

# Where the lab host stands. Sets state: installed, booted (on the USB key) or
# empty; address; and current, the name of an installed lab host.
find_state() {
    state=""
    if [ -f "$address_file" ]; then
        address="$(cat "$address_file")"
        # If Debian was just installed, only root can connect.
        if current="$(on_lab_host "$lab_ssh" "$ADMIN_USER" hostname 2>/dev/null ||
            on_lab_host "$lab_ssh" root hostname 2>/dev/null)"; then
            state=installed
            return 0
        fi
    fi
    if [ -f "$approved_file" ]; then
        address="$(approved_address)"
        if on_lab_host "$seed_ssh" "$SEED_USER" sudo -n true 2>/dev/null; then
            state=booted
            printf 'The lab host is already booted on the USB key.\n'
        fi
    fi
}

# Stop if the code would install other versions over those of the installed lab: see
# scripts/versions.
check_versions() {
    local changed
    if [ "$state" = installed ] &&
        ! changed="$("$venv/bin/python" scripts/versions "$steps_file" check "${step_folders[@]}")"; then
        die "deploy does not upgrade an installed lab. This one has: ${changed:-versions that cannot be read}. Nothing was changed. Use the code that installed it again, or redeploy from scratch: see \"Update the lab\" in docs/workflow.md."
    fi
}

# Ask what to do with the lab already installed, if there is one. Sets state:
# installed to continue, anything else to install the lab host.
# Never install again by surprise: a lab that is installed is only erased if you
# choose it. Without a terminal, deploy continues.
choose_what_to_do() {
    local choice file keys
    # Set to restart the installed lab host on the USB key, to redeploy it.
    installed_address=""
    while true; do
        find_state
        if [ "$state" = booted ] || [ ! -f "$address_file" ]; then
            break
        fi
        choice="continue"
        if [ -t 0 ]; then
            # The names of the USB keys, as your authenticator app shows them.
            keys="$(for file in "$usb_keys_dir"/*.json; do [ ! -f "$file" ] || basename "$file" .json; done)"
            # shellcheck disable=SC2086 # one argument for each key
            ask "no choice made." lab "$(cat "$address_file")" "${state:-unreachable}" "$work_dir/choice" $keys
            choice="$(cat "$work_dir/choice")"
        fi
        case "$choice" in
            continue)
                if [ "$state" = installed ]; then
                    if [ -n "$name" ] && [ "$name" != "$current" ]; then
                        die "the lab host is already installed as $current: --name only works with a new installation."
                    fi
                    break
                elif [ ! -t 0 ]; then
                    die "the lab host installed at $(cat "$address_file") does not answer. Check that it is on, then run ./deploy again."
                fi
                ;;
            reinstall | new-key)
                [ "$state" != installed ] || installed_address="$(cat "$address_file")"
                if [ "$choice" = new-key ]; then
                    # The USB keys made before are no longer accepted.
                    rm -rf "$DATA_DIR/receiver" "$DATA_DIR/controller" "$DATA_DIR/checksums"
                fi
                state=""
                break
                ;;
        esac
    done
}
