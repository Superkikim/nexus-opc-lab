terraform {
  required_version = ">= 1.9"

  required_providers {
    proxmox = {
      source  = "bpg/proxmox"
      version = "0.125.1"
    }
  }

  # The state goes into the data directory: deploy gives its path.
  backend "local" {}
}

# deploy gives the address of Proxmox VE and the token, as environment variables.
provider "proxmox" {}
