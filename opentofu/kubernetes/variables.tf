# Written by ansible/kubernetes-project.yml, from ansible/vars.yml.

variable "nodes" {
  description = "The instances of the cluster"
  type = map(object({
    role    = string
    address = string
    flavor  = string
    volume  = optional(string)
  }))
}

variable "flavors" {
  description = "The sizes of OpenStack's instances"
  type        = map(object({ cores = number, memory = number, disk = number }))
}

variable "network" {
  description = "The cluster's network"
  type        = string
}

variable "external_network" {
  description = "Name of OpenStack's network that reaches the lab"
  type        = string
}

variable "image" {
  description = "Name of the image of the instances"
  type        = string
}

variable "dns_servers" {
  description = "DNS servers of the local network"
  type        = list(string)
}

variable "admin_user" {
  description = "The account that administers the instances"
  type        = string
}

variable "ssh_public_key" {
  description = "The lab's SSH key, which opens the instances"
  type        = string
}

variable "lab_host_address" {
  description = "Address of the lab host on the internal network, which SSH and the API come through"
  type        = string
}

variable "client_networks" {
  description = "Networks that reach the services of the cluster"
  type        = list(string)
}

variable "api_port" {
  type = number
}

variable "node_ports" {
  type = object({ first = number, last = number })
}
