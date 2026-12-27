# Install Ceph.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

playbook ceph.yml "$ceph_vms" "$MONITORING_VM"
