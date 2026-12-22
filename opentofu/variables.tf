# The lab host, described by ansible/vms-prepare.yml.

variable "node" {
  description = "Name of the lab host"
  type        = string
}

variable "cores" {
  description = "Number of CPU cores"
  type        = number
}

variable "memory_gib" {
  description = "Memory"
  type        = number
}

variable "vms_gib" {
  description = "Space for the system disks of the virtual machines"
  type        = number
}

variable "ssd_gib" {
  description = "Space for Ceph on each SSD"
  type        = number
}

variable "extra_ssd_gib" {
  description = "Space for Ceph on each additional SSD"
  type        = list(number)
  default     = []
}

variable "hdds" {
  description = "The HDDs: one Ceph virtual machine each"
  type        = list(string)

  validation {
    condition     = length(var.hdds) >= var.min_hdds
    error_message = "The lab needs at least ${var.min_hdds} HDDs."
  }
}

variable "vms_storage" {
  description = "Storage of the system disks in Proxmox VE"
  type        = string
}

variable "images_storage" {
  description = "Storage of the system images in Proxmox VE"
  type        = string
}

variable "ssd_storages" {
  description = "Storages of Ceph's space on the SSDs in Proxmox VE"
  type        = list(string)
}

variable "debian_image" {
  description = "System of the virtual machines"
  type        = object({ url = string, sha512 = string })
}

variable "internal_bridge" {
  description = "Bridge of the internal network"
  type        = string
}

variable "internal_network" {
  description = "Internal network"
  type        = string
}

variable "internal_gateway" {
  description = "Address of the lab host on the internal network"
  type        = string
}

variable "dns_servers" {
  description = "DNS servers of the local network"
  type        = list(string)
}

variable "dns_domain" {
  description = "DNS domain of the local network"
  type        = string
}

# Given by deploy.

variable "admin_user" {
  description = "The account that administers the virtual machines"
  type        = string
}

variable "min_hdds" {
  description = "Number of HDDs the lab needs at least"
  type        = number
}

variable "controller_vm" {
  description = "Name of OpenStack's controller"
  type        = string
}

variable "compute_vm" {
  description = "Name of OpenStack's compute node"
  type        = string
}

variable "monitoring_vm" {
  description = "Name of the monitoring virtual machine"
  type        = string
}

variable "identity_vm" {
  description = "Name of the single sign-on virtual machine"
  type        = string
}

variable "ssh_public_key" {
  description = "The lab's SSH key, which opens the virtual machines"
  type        = string
}
