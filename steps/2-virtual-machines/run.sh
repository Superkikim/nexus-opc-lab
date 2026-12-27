# Create the virtual machines, and open the lab to the local network.
# Sets vms and ceph_vms: their names, separated by commas.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

playbook vms-prepare.yml

# OpenTofu talks to Proxmox VE through SSH, which already trusts the lab host:
# its certificate does not matter.
port="$(free_port)"
open_tunnel "Proxmox VE" -L "127.0.0.1:$port:127.0.0.1:$PROXMOX_PORT"
export PROXMOX_VE_ENDPOINT="https://127.0.0.1:$port/"
export PROXMOX_VE_INSECURE=true
PROXMOX_VE_API_TOKEN="$(cat "$token_file")"
export PROXMOX_VE_API_TOKEN

printf '\nCreating the virtual machines (a few minutes)...\n'
prepare_tofu "$tofu_dir"
create_vms() {
    tofu_apply "Virtual machines" -parallelism=4 -var-file="$description" \
        -var "ssh_public_key=$(cat "$ssh_key.pub")" -var "admin_user=$ADMIN_USER" -var "min_hdds=$MIN_HDDS" \
        -var "controller_vm=$CONTROLLER_VM" -var "compute_vm=$COMPUTE_VM" -var "monitoring_vm=$MONITORING_VM" \
        -var "identity_vm=$IDENTITY_VM"
}
create "the virtual machines" create_vms
tofu output -json vms >"$vms_file"
close_tunnel
# Only OpenTofu needs the token.
unset PROXMOX_VE_API_TOKEN PROXMOX_VE_ENDPOINT PROXMOX_VE_INSECURE

reach_servers proxmox_virtual_environment_vm.vm "$vms_file" "$vms_known_hosts" "$vms_ssh"
vms="$(python3 -c 'import json, sys; print(",".join(json.load(open(sys.argv[1]))))' "$vms_file")"
# Ceph's virtual machines have the HDDs, in the order of their addresses, as
# in common/vars.yml.
ceph_vms="$(python3 -c 'import ipaddress, json, sys; vms = json.load(open(sys.argv[1])); print(",".join(sorted((name for name, vm in vms.items() if vm["hdd"]), key=lambda name: ipaddress.ip_address(vms[name]["address"]))))' "$vms_file")"

# The local network only reaches what is meant for people.
playbook lan-access.yml
playbook vms-disks.yml
playbook vms-power.yml
# Their start is seen from the lab host, then they are checked from the inside.
playbook vms-boot.yml
playbook vms.yml "$vms"
