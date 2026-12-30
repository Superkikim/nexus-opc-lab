# Create the instances of Kubernetes in OpenStack, and install it on them.
# Sets nodes: their names, separated by commas.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

mkdir -p "$kubernetes_dir"
playbook kubernetes-project.yml "$CONTROLLER_VM"

# OpenTofu talks to OpenStack through SSH: its API is inside the lab. It is
# prepared first: its download does not go that way.
prepare_tofu "$kubernetes_dir"
port="$(free_port)"
open_tunnel OpenStack -D "127.0.0.1:$port"

printf '\nCreating the instances of Kubernetes (a few minutes)...\n'
# The project's credential: nothing outside the project can be touched with it.
credential() {
    python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$kubernetes_dir/openstack.json" "$1"
}
credential ca >"$work_dir/openstack-ca.pem"
create_instances() {
    HTTPS_PROXY="socks5://127.0.0.1:$port" NO_PROXY="" \
        OS_AUTH_URL="$(credential auth_url)" OS_AUTH_TYPE=v3applicationcredential \
        OS_APPLICATION_CREDENTIAL_ID="$(credential id)" OS_APPLICATION_CREDENTIAL_SECRET="$(credential secret)" \
        OS_CACERT="$work_dir/openstack-ca.pem" \
        tofu_apply "Instances of Kubernetes" -var-file="$kubernetes_dir/cluster.tfvars.json"
}
create "the instances of Kubernetes" create_instances
tofu output -json cluster >"$kubernetes_nodes"
close_tunnel

reach_servers openstack_compute_instance_v2.node "$kubernetes_nodes" "$kubernetes_known_hosts" "$kubernetes_ssh"
# The control plane first: its long tasks are the ones deploy shows.
nodes="$(python3 -c 'import json, sys; nodes = json.load(open(sys.argv[1]))["nodes"]; print(",".join(sorted(nodes, key=lambda name: (nodes[name]["role"] != "control", name))))' "$kubernetes_nodes")"
kubernetes_control="${nodes%%,*}"
# Apart: the new nodes restart, which ends what follows their long tasks.
playbook nodes.yml "$nodes"
playbook kubernetes.yml "$nodes,$MONITORING_VM" "$MONITORING_VM"

# Its front door has an address: show it on the lab host.
lan_access="$(folder_of virtual-machines)/lan-access.yml"
playbook "$lan_access"
