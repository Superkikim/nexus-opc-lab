# The secrets of the lab, step by step: see scripts/vault.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# The file given with --vault-password-file, from the folder nol was called from.
# scripts/vault reads it if the vault does not open with the password it knows.
find_vault_password_file() {
    if [ -n "$vault_password_file" ]; then
        [[ "$vault_password_file" == /* ]] || vault_password_file="$called_from/$vault_password_file"
        [ -f "$vault_password_file" ] && [ -r "$vault_password_file" ] || die "cannot read $vault_password_file, given with --vault-password-file."
    fi
    export LAB_VAULT_PASSWORD_FILE="$vault_password_file"
}

# Before a step: its passwords go into the vault, then Ansible gets those of the
# steps so far, in a file that only lasts as long as nol.
# Argument: the number of the step.
begin_step_secrets() {
    if [ "$1" = "$BOOT_STEP" ]; then
        # The vault is made once the disks are confirmed: no secret until then.
        printf '{}\n' >"$lab_secrets"
    else
        vault begin "$1" "$DATA_DIR" "$vault_password" "$lab_secrets" "$ADMIN_USER" "$SSO_USER"
    fi
}

# After a step: the keys and files it made go into the vault, and the addresses of
# its web pages. Argument: the number of the step.
end_step_secrets() {
    if [ "$1" = "$BOOT_STEP" ]; then
        # The disks are confirmed: this is the vault of the lab to install.
        vault create "$DATA_DIR" "$vault_password"
    fi
    vault end "$1" "$DATA_DIR" "$vault_password"
}

# It says by itself why it fails. Ctrl-C at its question gives the status 130.
vault() {
    "$venv/bin/python" scripts/vault "$@" || exit $?
}
