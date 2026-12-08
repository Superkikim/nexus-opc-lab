output "vms" {
  description = "The virtual machines, for Ansible"
  value = {
    for name, vm in local.vms : name => {
      id      = proxmox_virtual_environment_vm.vm[name].vm_id
      address = "${var.internal_network}.${vm.number}"

      # The HDD to give it, if any, and where its Ceph disks are attached.
      hdd   = vm.hdd
      disks = { for disk in concat(vm.ssd_disks[*].name, vm.hdd != null ? ["hdd"] : []) : disk => local.slots[disk] }
    }
  }
}
