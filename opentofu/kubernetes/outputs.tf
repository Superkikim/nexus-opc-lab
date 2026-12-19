output "cluster" {
  description = "The cluster's nodes and network, for Ansible"
  value = {
    subnet_id = openstack_networking_subnet_v2.cluster.id
    nodes = {
      for name, node in var.nodes : name => {
        role     = node.role
        address  = openstack_networking_floatingip_v2.node[name].address
        internal = node.address
      }
    }
  }
}
