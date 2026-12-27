# The secrets of the lab, step by step: see scripts/vault.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# Before a step: the passwords it needs are in the vault, and given to Ansible.
# Argument: the number of the step.
begin_step_secrets() {
    if [ "$1" = "$BOOT_STEP" ]; then
        # The vault is made once the disks are confirmed: no secret until then.
        printf '{}\n' >"$lab_secrets"
    else
        open_vault
    fi
}

# After a step: what it made goes into the vault.
# Argument: the number of the step.
end_step_secrets() {
    if [ "$1" = "$BOOT_STEP" ]; then
        # The disks are confirmed: this is the vault of the lab to install.
        open_vault
    elif [ "$1" = "$last_step" ]; then
        # The keys and files made on the way, and the addresses.
        "$venv/bin/python" scripts/vault collect "$DATA_DIR" "$services_file" "$vault_password" ||
            die "cannot complete the vault."
    fi
}

# Open the vault, or make it, unless this run already did. Ansible reads the
# passwords from a file that only lasts as long as deploy.
open_vault() {
    if [ ! -f "$vault_password" ]; then
        "$venv/bin/python" scripts/vault open "$DATA_DIR" "$lab_secrets" "$vault_password" "$ADMIN_USER" "$SSO_USER" ||
            die "cannot open the vault."
    fi
}
