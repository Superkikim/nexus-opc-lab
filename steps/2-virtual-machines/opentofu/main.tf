# The virtual machines of the lab. See ../README.md.

# --- What to create ------------------------------------------------------------

locals {
  # Memory of the lab host itself and of the virtual machines, in GiB: see
  # sizing.json, which the lab host report reads too.
  memory = jsondecode(file("${path.module}/../../../common/sizing.json")).memory_gib

  # Size of an HDD's journal, in GiB.
  journal = 20

  # Where Proxmox VE attaches Ceph's disks: scsi0 is the system disk.
  slots = { journal = "scsi1", ssd = "scsi2", hdd = "scsi3" }

  # Ceph: one virtual machine per HDD. The first ones also have an SSD disk each.
  # Journals go to one system SSD, then to the other. The SSD disks there have the
  # same size: what the journals leave. An additional SSD is one more SSD disk,
  # the whole disk, for the next virtual machine.
  ssds      = length(var.ssd_storages)
  ssd_disk  = var.ssd_gib - local.journal * ceil(length(var.hdds) / local.ssds)
  ssd_count = local.ssds + length(var.extra_ssds)

  ceph = {
    for i, hdd in var.hdds : "ceph${i + 1}" => {
      group  = "ceph"
      number = 41 + i
      cards  = 1
      cores  = 2
      memory = local.memory.ceph + (i < local.ssd_count ? local.memory.ceph_ssd_disk : 0)
      disk   = 20
      hdd    = hdd
      ssd    = i >= local.ssds && i < local.ssd_count ? var.extra_ssds[i - local.ssds] : null
      ssd_disks = concat(
        [{ name = "journal", storage = var.ssd_storages[i % local.ssds], size = local.journal }],
        i < local.ssds ? [{ name = "ssd", storage = var.ssd_storages[i], size = local.ssd_disk }] : [],
      )
    }
  }

  # OpenStack, monitoring and single sign-on, with the names deploy gives. null: what the others
  # leave. The controller has a second network card, for OpenStack's instances.
  others = {
    (var.controller_vm) = { group = "openstack", number = 11, cards = 2, cores = 4, memory = local.memory.controller, disk = null, hdd = null, ssd = null, ssd_disks = [] }
    (var.compute_vm)    = { group = "openstack", number = 21, cards = 1, cores = floor(var.cores * 3 / 4), memory = null, disk = 40, hdd = null, ssd = null, ssd_disks = [] }
    (var.monitoring_vm) = { group = "monitoring", number = 31, cards = 1, cores = 2, memory = local.memory.monitoring, disk = 40, hdd = null, ssd = null, ssd_disks = [] }
    (var.identity_vm)   = { group = "identity", number = 32, cards = 1, cores = 2, memory = local.memory.identity, disk = 20, hdd = null, ssd = null, ssd_disks = [] }
  }

  planned     = merge(local.ceph, local.others)
  memory_left = var.memory_gib - local.memory.host - sum([for vm in local.planned : vm.memory if vm.memory != null])
  disk_left   = var.vms_gib - sum([for vm in local.planned : vm.disk if vm.disk != null])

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

  # Ceph's SSD disks on the system SSDs. Whole disks are added by vms-disks.yml.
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
    # remove it in Proxmox VE, then run deploy.
    prevent_destroy = true

    # Disks are only created: the whole disks, added later, must stay. So must the
    # power order, set by vms-power.yml.
    ignore_changes = [disk, startup]

    precondition {
      condition     = each.value.memory >= 2 && each.value.disk >= 20
      error_message = "The lab host is too small: ${each.value.memory} GiB of memory and ${each.value.disk} GiB of disk left for ${each.key}."
    }
  }
}
