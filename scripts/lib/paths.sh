# Where nol keeps things.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# The tools, ignored by Git: they can be downloaded again.
tools=deploy_data/tools
venv="$tools/venv"                       # Ansible, and the library of the vault
tofu_home="$tools/opentofu"

# Name the data directory of the lab, ignored by Git too, and what is in it: to
# keep as long as the lab exists. The file .env can give another one.
find_data_dir() {
    DATA_DIR=""
    if [ -f .env ]; then
        # shellcheck disable=SC1091 # yours: not in the repository
        . ./.env
    fi
    DATA_DIR="${DATA_DIR:-deploy_data/lab}"
    if [[ "$DATA_DIR" != /* ]]; then
        DATA_DIR="$PWD/$DATA_DIR"
    fi

    approved_file="$DATA_DIR/receiver/approved.json"  # the lab host, booted on the USB key
    booted_file="$DATA_DIR/receiver/booted.json"  # there while it waits for your code
    usb_keys_dir="$DATA_DIR/receiver/keys"      # the USB keys made for this lab
    seed_ssh="$DATA_DIR/controller/ssh_config"  # how to reach the live system of the USB key
    address_file="$DATA_DIR/address"            # the lab host's address, once Debian is installed
    mac_file="$DATA_DIR/mac"                    # its network card, to turn it on
    options_dir="$DATA_DIR/options"             # the options given before
    lock_file="$DATA_DIR/running"               # the command that changes the lab now
    steps_file="$DATA_DIR/steps.json"           # the steps installed in this lab, and their versions
    logs_dir="$DATA_DIR/logs"                   # a folder for each run
    ssh_dir="$DATA_DIR/ssh"                     # the lab's own SSH key, and how to reach it
    lab_ssh="$ssh_dir/config"
    ssh_key="$ssh_dir/id_ed25519"
    known_hosts="$ssh_dir/known_hosts"          # the lab host's host key
    vms_ssh="$ssh_dir/vms"                      # the virtual machines, and their host keys
    vms_known_hosts="$ssh_dir/known_hosts_vms"
    tofu_dir="$DATA_DIR/opentofu"               # what OpenTofu needs and remembers
    description="$tofu_dir/lab-host.tfvars.json" # the lab host, as Proxmox VE sees it
    token_file="$tofu_dir/token"                # OpenTofu's access to Proxmox VE
    vms_file="$tofu_dir/vms.json"               # the virtual machines, as OpenTofu made them
    openstack_dir="$DATA_DIR/openstack"         # how to reach OpenStack
    services_file="$DATA_DIR/services.json"     # the web pages of the lab
    kubernetes_dir="$DATA_DIR/kubernetes"       # the cluster: its access, and OpenTofu's state
    kubernetes_nodes="$kubernetes_dir/nodes.json"
    kubernetes_gateway="$kubernetes_dir/gateway" # the address of its front door
    kubernetes_ssh="$ssh_dir/kubernetes"        # its nodes, and their host keys
    kubernetes_known_hosts="$ssh_dir/known_hosts_kubernetes"
    vault_file="$DATA_DIR/vault.kdbx"           # the passwords and keys: see scripts/vault
    vault_store="$DATA_DIR/secrets.json"        # the password of the vault

    # For scripts/lab.py, which looks at the lab.
    export LAB_ADDRESS_FILE="$address_file" LAB_APPROVED_FILE="$approved_file" LAB_KEYS_DIR="$usb_keys_dir" \
        LAB_LOCK_FILE="$lock_file" LAB_LOGS_DIR="$logs_dir" LAB_OPTIONS_DIR="$options_dir" LAB_SEED_SSH="$seed_ssh" \
        LAB_SERVICES_FILE="$services_file" LAB_SSH="$lab_ssh" LAB_STEPS_FILE="$steps_file" LAB_VMS_FILE="$vms_file" \
        LAB_ADMIN_USER="$ADMIN_USER" LAB_DEFAULT_NAME="$DEFAULT_NAME" LAB_MONITORING_VM="$MONITORING_VM" LAB_SEED_USER="$SEED_USER"
}

# Make the data directory. It holds secrets: what is created there is private.
make_data_dir() {
    umask 077
    { mkdir -p "$DATA_DIR" && chmod 700 "$DATA_DIR"; } || die "cannot create the data directory: $DATA_DIR"
}

# Make the folder of what only lasts as long as nol, and name what is in it.
# Its path is short: Ansible keeps its SSH sockets there, whose paths are limited.
make_work_dir() {
    work_dir="$(mktemp -d /tmp/lab.XXXXXX)"
    tunnel="$work_dir/tunnel"                   # nol's own SSH connection to the lab host
    applied="$work_dir/apply"                   # what OpenTofu did
    survey_file="$work_dir/survey.json"         # the disks, before the installation
    confirmed_file="$work_dir/confirmed.json"   # what you confirmed, before the installation
    health_file="$work_dir/disk-health.json"    # the wear of the disks, from the report
    lab_secrets="$work_dir/secrets.json"        # the passwords, for Ansible
    vault_password="$work_dir/vault-password"   # the one of the vault, once it is open
}
