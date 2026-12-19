terraform {
  required_version = ">= 1.9"

  required_providers {
    openstack = {
      source  = "terraform-provider-openstack/openstack"
      version = "3.6.0"
    }
  }

  # The state goes into the data directory: deploy gives its path.
  backend "local" {}
}

# deploy gives the address of OpenStack and the project's credential, as
# environment variables: it only manages what is in that project.
provider "openstack" {}
