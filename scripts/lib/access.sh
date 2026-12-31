# How to reach the lab, once it is installed.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# Passwords are named, never shown.
access() {
    local vault_key="Its password is vault_password in $vault_store. You can
  change it in KeePassXC, according to your security needs: nol then asks
  for it."
    if ! grep -q vault_password "$vault_store"; then
        vault_key="Its password is the one you chose. nol does not keep it: it asks for it."
    fi
    scripts/report --services "$services_file"
    cat <<EOF

  Passwords and keys are in the lab's vault, a KeePass database:
    $vault_file
  Open it with KeePassXC: https://keepassxc.org/download/
  $vault_key
  The lab is deployed: you may also change the passwords of its accounts, in each
  service first, then in the vault.
  Every page also takes $SSO_USER, through single sign-on: it is the first
  entry of the vault. It manages the other accounts, in Keycloak. The accounts
  above stay, for the day single sign-on is down.
  On Proxmox VE, the realm is "sso" for $SSO_USER, "Linux PAM" for $ADMIN_USER.
  The browser warns about the certificates: they are the lab's own, accept them.

  SSH to the lab host, or to a virtual machine:
    ssh -F "$lab_ssh" $address
    ssh -F "$lab_ssh" ${vms%%,*}
  Virtual machines: ${vms//,/, }
  Kubernetes' nodes: ${nodes//,/, }
EOF
    if [ -z "$ip" ]; then
        printf '  Reserve the address %s on your DHCP server, or give it a fixed one with\n  ./nol deploy --ip.\n' "$address"
    fi
}
