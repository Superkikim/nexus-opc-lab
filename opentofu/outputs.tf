output "vms" {
  description = "The virtual machines: Proxmox VE's number, address"
  value = {
    for name, vm in local.vms : name => {
      id      = proxmox_virtual_environment_vm.vm[name].vm_id
      address = "${var.internal_network}.${vm.number}"
    }
  }
}
