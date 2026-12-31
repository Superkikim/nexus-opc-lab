# Ansible, which configures the servers.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

prepare_ansible() {
    export ANSIBLE_CONFIG="$PWD/common/ansible.cfg"
    export ANSIBLE_HOME="$PWD/$tools/ansible"
    export ANSIBLE_SSH_CONTROL_PATH_DIR="$work_dir"
    export PYTHONWARNINGS=ignore
}

# Run a playbook on the installed lab, with its administration account.
# Arguments: the playbook, its hosts, and another server to follow: see playbook_as.
playbook() {
    playbook_as "$lab_ssh" "$ADMIN_USER" "$@"
}

# Run a playbook, showing the progress of its long tasks on the first host.
# Arguments: SSH configuration, user, playbook, the hosts to run it on, separated
# by commas (default: the lab host), and another server where long tasks run, to
# show their progress too (optional). The playbook is one of the running step, or
# the path of another one.
playbook_as() {
    local file="$3" hosts="${4:-$address}" variables
    if [[ "$file" != */* ]]; then
        file="$step_folder/$file"
    fi
    variables="$(python3 -c 'import json, sys; print(json.dumps(dict(zip(sys.argv[1::2], sys.argv[2::2]))))' \
        log "$LOG" ip "$ip" lab_host_name "${name:-$DEFAULT_NAME}" address_file "$address_file" mac_file "$mac_file" \
        ssh_public_key_file "$ssh_key.pub" known_hosts_file "$known_hosts" host_key_alias "$host_key_alias" \
        description_file "$description" token_file "$token_file" vms_file "$vms_file" \
        openstack_dir "$openstack_dir" services_file "$services_file" vault_file "$vault_file" confirmed_file "$confirmed_file" survey_file "$survey_file" \
        health_file "$health_file" min_hdds "$MIN_HDDS" \
        ssd_gb "$SSD_GB" min_ssd_gb "$MIN_SSD_GB" restart_mark "$RESTART_MARK" \
        admin_user "$ADMIN_USER" proxmox_port "$PROXMOX_PORT" ceph_port "$CEPH_PORT" \
        controller_vm "$CONTROLLER_VM" compute_vm "$COMPUTE_VM" monitoring_vm "$MONITORING_VM" \
        identity_vm "$IDENTITY_VM" sso_user "$SSO_USER" lab_host_address "${address:-}" \
        kubernetes_dir "$kubernetes_dir" kubernetes_nodes_file "$kubernetes_nodes" \
        kubernetes_gateway_file "$kubernetes_gateway" kubernetes_control_vm "${kubernetes_control:-}" \
        download_tries "$DOWNLOAD_TRIES" download_pause "$DOWNLOAD_PAUSE")"
    # shellcheck disable=SC2086 # no argument if it is empty
    scripts/progress "$1" "$2" "$LOG" "${hosts%%,*}" ${5:-} &
    progress=$!
    "$venv/bin/ansible-playbook" -i "$hosts," -u "$2" --ssh-common-args="-F '$1'" \
        -e "@$lab_secrets" -e "$variables" "$file"
    stop_progress
}
