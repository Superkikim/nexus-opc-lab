# How to reach the lab, once it is installed.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# A path to copy into a command, from any folder. Argument: the path, absolute.
to_copy() {
    case "$1" in
        *[[:space:]]*) printf '"%s"' "$1" ;;
        *) printf '%s' "$1" ;;
    esac
}

# Passwords are named, never shown. The advice is in docs/getting-started.md.
access() {
    local vault_key
    vault_key="vault_password, in $(to_copy "$vault_store")"
    if ! grep -q vault_password "$vault_store"; then
        vault_key="the one you chose"
    fi
    printf '\n  Web pages\n'
    scripts/report --services "$services_file"
    cat <<EOF

  Sign in
    User         $SSO_USER, with single sign-on (Proxmox VE: realm "sso")
    Password     first entry of the vault

  Vault, to open with KeePassXC
    File         $(to_copy "$vault_file")
    Password     $vault_key

  SSH
    Command      ssh -F $(to_copy "$lab_ssh") <server>
    Servers      $address (lab host)
                 ${vms//,/, }
                 ${nodes//,/, }
EOF
    if [ -z "$ip" ]; then
        printf '\n  Address\n    %s comes from your DHCP server: reserve it there, or run\n    ./nol deploy --rerun --ip <ADDRESS>\n' "$address"
    fi
    printf '\n  More: %s\n' "$(to_copy "$PWD/docs/getting-started.md")"
}
