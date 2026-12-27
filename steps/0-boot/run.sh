# Boot the lab host on the USB key, look at it, and confirm the installation.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

usb_key="$step_folder/files/usb-key"

# Restart the installed lab host on the lab's USB key, to redeploy it: at once
# if the key is in it, and you agree; as soon as you put it in otherwise.
restart_on_key() {
    local found device size label
    if found="$("$usb_key" find "$lab_ssh" "$ADMIN_USER" "$installed_address" "$usb_keys_dir")"; then
        read -r device size label <<<"$found"
        scripts/ask restart "$device" "$size" "$label" "$work_dir/restart" || die "no choice made."
        if [ "$(cat "$work_dir/restart")" = yes ]; then
            restart_lab_host "$device"
        fi
        return 0
    fi
    printf '\nPut the USB key in the lab host: it then restarts on it by itself.\n'
    (
        until found="$("$usb_key" find "$lab_ssh" "$ADMIN_USER" "$installed_address" "$usb_keys_dir" 2>/dev/null)"; do
            sleep 5
        done
        restart_lab_host "${found%% *}"
    ) &
    key_watcher=$!
}

restart_lab_host() {
    if "$usb_key" restart "$lab_ssh" "$ADMIN_USER" "$installed_address" "$1"; then
        printf '\nThe lab host restarts on the USB key. If it does not, choose the key in its boot menu.\n'
    else
        printf '\nChoose the USB key in the boot menu of the lab host.\n'
    fi
}

if [ "$state" != booted ]; then
    # Create a USB key the first time only, then use the keys already created.
    if ls "$usb_keys_dir"/*.json >/dev/null 2>&1; then
        command=receiver
        waiting="Start the lab host on the USB key, and type the code of your authenticator app on it."
    else
        command=create
        waiting="Follow the terminal: make the USB key, start the lab host on it, and type the code of your authenticator app."
    fi
    if [ -n "$installed_address" ]; then
        restart_on_key
    fi
    event ask message "$waiting"
    nexus-seed/nexus-seed "$command" --once --data-dir "$DATA_DIR"
    event answer message "The lab host is started on the USB key, and approved."
    stop_key_watcher
fi
address="$(approved_address)"

# The lab host opens SSH a few seconds after its approval.
wait_for_lab_host "$seed_ssh" "$SEED_USER" "$SSH_TIMEOUT" sudo -n true

printf 'Checking the lab host...\n'
"$step_folder/files/lab-host-report" "$approved_file" "$seed_ssh" "$DATA_DIR/lab-host-report.md" "$SSD_GB" "$MIN_SSD_GB" "$MIN_HDDS"

# The last chance to read the report: installing Debian erases the disks.
scripts/ask install || die "not confirmed."
playbook_as "$seed_ssh" "$SEED_USER" confirm.yml
# An address: a lab was installed.
previous_lab=""
if [ -f "$address_file" ]; then
    previous_lab=previous-lab
fi
# shellcheck disable=SC2086 # no argument if it is empty
scripts/ask disks "$survey_file" "$confirmed_file" $previous_lab || die "not confirmed."
if [ -n "$previous_lab" ]; then
    forget_lab
fi
