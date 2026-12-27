# Install OpenStack, with a virtual machine of Ceph to make its storage there.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

mkdir -p "$openstack_dir"
playbook openstack.yml "$CONTROLLER_VM,$COMPUTE_VM,${ceph_vms%%,*}" "$MONITORING_VM"
