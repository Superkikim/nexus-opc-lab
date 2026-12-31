# The settings of nol. The versions and the settings of the services are in
# common/vars.yml, and in the vars.yml of each step.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# How long to wait for the lab host, in seconds: after its approval, and after
# a restart.
readonly SSH_TIMEOUT=60
readonly RESTART_TIMEOUT=600

# How long the lab may take to stop, and each stage of its start, in seconds: more
# than the waits of power_order, in common/vars.yml, all together.
readonly STOP_TIMEOUT=1200
readonly START_TIMEOUT=1200

# How long after the lab host started the rest may still be starting, in seconds.
readonly START_LASTS=900

# Downloads, here and on the lab: how many tries, and the pause between two, in
# seconds. A mirror or a registry can fail for a moment. What OpenTofu creates is
# tried again only once: a failure there is seldom a moment's.
readonly DOWNLOAD_TRIES=5
readonly DOWNLOAD_PAUSE=15
readonly APPLY_TRIES=2

# Log of the long tasks on the lab host, followed by scripts/progress.
readonly LOG=/var/log/lab-install.log

# A mark on the lab host while it restarts: it disappears with the restart.
readonly RESTART_MARK=/run/lab-restarting

# The step where you boot the lab host, answer, and confirm. It only runs for a
# lab host to install, and its console output is not recorded.
readonly BOOT_STEP=0

# The lab host's name, unless --name gives another one.
readonly DEFAULT_NAME=nexus-opc-lab

# The account of the nexus-seed live system, which installs Debian.
readonly SEED_USER=seed

# The account that administers the lab host and the virtual machines. It also
# logs in to the web interfaces. Its passwords are in the vault: see scripts/vault.
readonly ADMIN_USER=opc

# The administrator of single sign-on, which the web interfaces accept. Its
# password is in the vault. Not the name of the account above,
# whose own logins stay, for the day single sign-on is down.
readonly SSO_USER=labadmin

# The disks the lab needs: at least two SSDs of SSD_GB, and at least MIN_HDDS
# HDDs. A lab host reports sizes a little below the ones it is sold with: an SSD
# is accepted from MIN_SSD_GB. See docs/getting-started.md.
readonly SSD_GB=500
readonly MIN_SSD_GB=450
readonly MIN_HDDS=3

# The virtual machines that are not Ceph's: OpenStack's controller and compute
# node, the monitoring and single sign-on. OpenTofu creates them with these names.
readonly CONTROLLER_VM=controller
readonly COMPUTE_VM=compute
readonly MONITORING_VM=monitoring
readonly IDENTITY_VM=identity

# Ports of the web interfaces of Proxmox VE and Ceph.
readonly PROXMOX_PORT=8006
readonly CEPH_PORT=8443
