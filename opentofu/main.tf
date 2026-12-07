# The virtual machines of the lab. See docs/steps/virtual-machines.md.

# --- What to create ------------------------------------------------------------

locals {
  # Memory kept for the machine itself, and size of an HDD's journal, in GiB.
  host_memory = 8
  journal     = 20

  # Ceph: one virtual machine per HDD. The first two also have an SSD disk.
  # Journals go to one SSD, then to the other. Both SSD disks have the same size:
  # what the journals leave.
  ssd_disk = var.ssd_gib - local.journal * ceil(length(var.hdds) / 2)

  ceph = {
    for i in range(length(var.hdds)) : "ceph${i + 1}" => {
      number = 41 + i
      cores  = 2
      memory = i < 2 ? 8 : 5
      disk   = 20
      ssd_disks = concat(
        [{ name = "journal", storage = "ssd${i % 2 + 1}", size = local.journal }],
        i < 2 ? [{ name = "ssd", storage = "ssd${i + 1}", size = local.ssd_disk }] : [],
      )
    }
  }

  # OpenStack and monitoring. The compute node gets the memory left by the others,
  # by blocks of 4 GiB, and the controller gets the disk space.
  ceph_memory = sum([for vm in local.ceph : vm.memory])
  ceph_disk   = sum([for vm in local.ceph : vm.disk])

  memory_left = var.memory_gib - local.host_memory - local.ceph_memory - 16 - 4
  disk_left   = var.vms_gib - local.ceph_disk - 40 - 40

  others = {
    controller = { number = 11, cores = 4, memory = 16, disk = local.disk_left, ssd_disks = [] }
    compute    = { number = 21, cores = floor(var.cores * 3 / 4), memory = floor(local.memory_left / 4) * 4, disk = 40, ssd_disks = [] }
    monitoring = { number = 31, cores = 2, memory = 4, disk = 40, ssd_disks = [] }
  }

  vms = merge(local.ceph, local.others)
}

# --- Their system ----------------------------------------------------------------

# Debian, ready to start.
resource "proxmox_download_file" "debian" {
  node_name    = var.node
  datastore_id = "local"
  content_type = "import"

  url                = "https://cloud.debian.org/images/cloud/trixie/20261130-2678/debian-13-generic-amd64-20261130-2678.qcow2"
  checksum_algorithm = "sha512"
  checksum           = "34df5beb4e112480ee30c205083cc0890ca2b9f27471b15dcf183799c3c5a547ce0b5fa75fcf1447a353ba077a9da1fee2820ef147027a977c57ffc3f8fe7af0"

  overwrite           = false
  overwrite_unmanaged = true
}

# --- The virtual machines ----------------------------------------------------------

resource "proxmox_virtual_environment_vm" "vm" {
  for_each = local.vms

  node_name = var.node
  name      = each.key
  vm_id     = 100 + each.value.number

  machine         = "q35"
  scsi_hardware   = "virtio-scsi-single"
  stop_on_destroy = true

  operating_system {
    type = "l26"
  }

  # The machine's own CPU: OpenStack runs virtual machines inside these.
  cpu {
    type  = "host"
    cores = each.value.cores
  }

  memory {
    dedicated = each.value.memory * 1024
  }

  network_device {
    bridge = "vmbr1"
  }

  # The system disk, a copy of the Debian image.
  disk {
    interface    = "scsi0"
    datastore_id = "vms"
    import_from  = proxmox_download_file.debian.id
    size         = each.value.disk
    iothread     = true
    discard      = "on"
    ssd          = true
  }

  # Ceph's SSD disks. Their HDD is added by ansible/vms-disks.yml.
  dynamic "disk" {
    for_each = each.value.ssd_disks
    content {
      interface    = "scsi${disk.key + 1}"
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
    datastore_id = "vms"

    user_account {
      username = "opc"
      keys     = [var.ssh_public_key]
    }

    ip_config {
      ipv4 {
        address = "${var.internal_network}.${each.value.number}/24"
        gateway = "${var.internal_network}.1"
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
    # Never erase a virtual machine by accident. To rebuild one, remove it in
    # Proxmox VE, then run deploy.
    prevent_destroy = true

    # Disks are only created: their HDD, added later, must stay.
    ignore_changes = [disk]

    precondition {
      condition     = each.value.memory >= 4 && each.value.disk >= 20
      error_message = "The machine is too small: ${each.value.memory} GiB of memory and ${each.value.disk} GiB of disk left for ${each.key}."
    }
  }
}
