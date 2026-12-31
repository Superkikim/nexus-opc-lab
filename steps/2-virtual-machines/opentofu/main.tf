# The virtual machines of the lab. See ../README.md.

# --- What to create ------------------------------------------------------------

locals {
  # Memory and disks, in GiB: see sizing.json, which the lab host report and the
  # partitioning read too.
  sizing = jsondecode(file("${path.module}/../../../common/sizing.json"))
  memory = local.sizing.memory_gib
  disks  = local.sizing.disk_gib

  # Where Proxmox VE attaches Ceph's disks: scsi0 is the system disk.
  slots = { journal = "scsi1", ssd = "scsi2", hdd = "scsi3" }

  # Ceph: one virtual machine per HDD. The first ones also have an SSD disk each:
  # one on each system SSD, then one for each additional SSD, the whole disk.
  # The journals of the HDDs are on the mirror, with the system disks: an SSD that
  # fails takes no journal with it.
  ssds      = length(var.ssd_storages)
  ssd_count = local.ssds + length(var.extra_ssds)

  ceph = {
    for i, hdd in var.hdds : "ceph${i + 1}" => {
      group  = "ceph"
      number = 41 + i
      cards  = 1
      cores  = 2
      memory = local.memory.ceph + (i < local.ssd_count ? local.memory.ceph_ssd_disk : 0)
      disk   = local.disks.ceph
      hdd    = hdd
      ssd    = i >= local.ssds && i < local.ssd_count ? var.extra_ssds[i - local.ssds] : null
      ssd_disks = concat(
        [{ name = "journal", storage = var.vms_storage, size = local.disks.journal }],
        i < local.ssds ? [{ name = "ssd", storage = var.ssd_storages[i], size = var.ssd_gib }] : [],
      )
    }
  }

  # OpenStack, monitoring and single sign-on, with the names nol gives. null: what the others
  # leave. The controller has a second network card, for OpenStack's instances.
  others = {
    (var.controller_vm) = { group = "openstack", number = 11, cards = 2, cores = 4, memory = local.memory.controller, disk = null, hdd = null, ssd = null, ssd_disks = [] }
    (var.compute_vm)    = { group = "openstack", number = 21, cards = 1, cores = floor(var.cores * 3 / 4), memory = null, disk = local.disks.compute, hdd = null, ssd = null, ssd_disks = [] }
    (var.monitoring_vm) = { group = "monitoring", number = 31, cards = 1, cores = 2, memory = local.memory.monitoring, disk = local.disks.monitoring, hdd = null, ssd = null, ssd_disks = [] }
    (var.identity_vm)   = { group = "identity", number = 32, cards = 1, cores = 2, memory = local.memory.identity, disk = local.disks.identity, hdd = null, ssd = null, ssd_disks = [] }
  }

  planned     = merge(local.ceph, local.others)
  memory_left = var.memory_gib - local.memory.host - sum([for vm in local.planned : vm.memory if vm.memory != null])
  disk_left   = var.vms_gib - sum([for vm in local.planned : vm.disk if vm.disk != null]) - local.disks.journal * length(var.hdds)

  vms = {
    for name, vm in local.planned : name => merge(vm, {
      memory = vm.memory != null ? vm.memory : floor(local.memory_left / 4) * 4
      disk   = vm.disk != null ? vm.disk : local.disk_left
    })
  }

  addresses = { for name, vm in local.vms : name => cidrhost(var.internal_network, vm.number) }
}

# --- Their system ----------------------------------------------------------------

# Debian, ready to start.
resource "proxmox_download_file" "debian" {
  node_name    = var.node
  datastore_id = var.images_storage
  content_type = "import"

  url                = var.debian_image.url
  checksum_algorithm = "sha512"
  checksum           = var.debian_image.sha512

  overwrite           = false
  overwrite_unmanaged = true
}

# --- The virtual machines ----------------------------------------------------------

resource "proxmox_virtual_environment_vm" "vm" {
  for_each = local.vms

  node_name = var.node
  name      = each.key
  vm_id     = 100 + each.value.number

  # Groups the virtual machines in Proxmox VE's "Tag View".
  tags = [each.value.group]

  machine         = "q35"
  scsi_hardware   = "virtio-scsi-single"
  stop_on_destroy = true

  # Never restart a virtual machine by surprise.
  reboot_after_update = false

  operating_system {
    type = "l26"
  }

  # The lab host's own CPU: OpenStack runs virtual machines inside these.
  cpu {
    type  = "host"
    cores = each.value.cores
  }

  memory {
    dedicated = each.value.memory * 1024
  }

  dynamic "network_device" {
    for_each = range(each.value.cards)
    content {
      bridge = var.internal_bridge
    }
  }

  # The system disk, a copy of the Debian image.
  disk {
    interface    = "scsi0"
    datastore_id = var.vms_storage
    import_from  = proxmox_download_file.debian.id
    size         = each.value.disk
    iothread     = true
    discard      = "on"
    ssd          = true
  }

  # Ceph's journals, and its SSD disks on the system SSDs. Whole disks are added
  # by vms-disks.yml.
  dynamic "disk" {
    for_each = each.value.ssd_disks
    content {
      interface    = local.slots[disk.value.name]
      datastore_id = disk.value.storage
      file_format  = "raw"
      size         = disk.value.size
      serial       = disk.value.name
      aio          = "native"
      iothread     = true
      ssd          = true
      backup       = false
    }
  }

  # What Debian sets up when it first starts (cloud-init).
  initialization {
    datastore_id = var.vms_storage

    user_account {
      username = var.admin_user
      keys     = [var.ssh_public_key]
    }

    ip_config {
      ipv4 {
        address = "${local.addresses[each.key]}/${split("/", var.internal_network)[1]}"
        gateway = var.internal_gateway
      }
    }

    dns {
      servers = var.dns_servers
      domain  = var.dns_domain
    }
  }

  # The Debian image expects a serial port.
  serial_device {}

  lifecycle {
    # Never erase a virtual machine by accident. To rebuild one, except Ceph's,
    # remove it in Proxmox VE, then run ./nol deploy.
    prevent_destroy = true

    # Disks are only created: the whole disks, added later, must stay. So must the
    # power order, set by vms-power.yml.
    ignore_changes = [disk, startup]

    precondition {
      condition     = each.value.memory >= 2 && local.disk_left >= local.disks.controller
      error_message = "The lab host is too small: ${each.value.memory} GiB of memory and ${each.value.disk} GiB of disk left for ${each.key}."
    }
  }
}
