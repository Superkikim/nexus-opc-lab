output "vms" {
  description = "The virtual machines, for Ansible"
  value = {
    for name, vm in local.vms : name => {
      id      = proxmox_virtual_environment_vm.vm[name].vm_id
      address = local.addresses[name]

      # The whole disks to give it, if any, and where its Ceph disks are attached.
      hdd = vm.hdd
      ssd = vm.ssd
      disks = { for disk in concat(
        vm.ssd_disks[*].name, vm.ssd != null ? ["ssd"] : [], vm.hdd != null ? ["hdd"] : []
      ) : disk => local.slots[disk] }
    }
  }
}
