# The instances of Kubernetes, their network and what may reach them. See
# docs/steps/kubernetes.md. The load balancers and the volumes are made later, by
# the cluster itself.

data "openstack_networking_network_v2" "external" {
  name = var.external_network
}

data "openstack_images_image_v2" "system" {
  name = var.image
}

# --- The network ---------------------------------------------------------------

resource "openstack_networking_network_v2" "cluster" {
  name = "kubernetes"
}

resource "openstack_networking_subnet_v2" "cluster" {
  name            = "kubernetes"
  network_id      = openstack_networking_network_v2.cluster.id
  cidr            = var.network
  dns_nameservers = var.dns_servers
}

resource "openstack_networking_router_v2" "cluster" {
  name                = "kubernetes"
  external_network_id = data.openstack_networking_network_v2.external.id
}

resource "openstack_networking_router_interface_v2" "cluster" {
  router_id = openstack_networking_router_v2.cluster.id
  subnet_id = openstack_networking_subnet_v2.cluster.id
}

# --- What may reach the nodes --------------------------------------------------

resource "openstack_networking_secgroup_v2" "nodes" {
  name = "kubernetes-nodes"
}

# The nodes among themselves: everything.
resource "openstack_networking_secgroup_rule_v2" "among_nodes" {
  security_group_id = openstack_networking_secgroup_v2.nodes.id
  direction         = "ingress"
  ethertype         = "IPv4"
  remote_group_id   = openstack_networking_secgroup_v2.nodes.id
}

# Administration only comes through the lab host.
resource "openstack_networking_secgroup_rule_v2" "administration" {
  for_each = { ssh = 22, api = var.api_port }

  security_group_id = openstack_networking_secgroup_v2.nodes.id
  direction         = "ingress"
  ethertype         = "IPv4"
  protocol          = "tcp"
  port_range_min    = each.value
  port_range_max    = each.value
  remote_ip_prefix  = "${var.lab_host_address}/32"
}

# The load balancers keep the address of who calls them.
resource "openstack_networking_secgroup_rule_v2" "services" {
  for_each = {
    for pair in setproduct(["tcp", "udp"], var.client_networks) : "${pair[0]}-${pair[1]}" => { protocol = pair[0], network = pair[1] }
  }

  security_group_id = openstack_networking_secgroup_v2.nodes.id
  direction         = "ingress"
  ethertype         = "IPv4"
  protocol          = each.value.protocol
  port_range_min    = var.node_ports.first
  port_range_max    = var.node_ports.last
  remote_ip_prefix  = each.value.network
}

resource "openstack_networking_secgroup_rule_v2" "ping" {
  for_each = toset(var.client_networks)

  security_group_id = openstack_networking_secgroup_v2.nodes.id
  direction         = "ingress"
  ethertype         = "IPv4"
  protocol          = "icmp"
  remote_ip_prefix  = each.value
}

# --- The nodes -----------------------------------------------------------------

resource "openstack_networking_port_v2" "node" {
  for_each = var.nodes

  name               = each.key
  network_id         = openstack_networking_network_v2.cluster.id
  security_group_ids = [openstack_networking_secgroup_v2.nodes.id]

  fixed_ip {
    subnet_id  = openstack_networking_subnet_v2.cluster.id
    ip_address = each.value.address
  }
}

# The system disk of the nodes that start from a volume, in its class.
resource "openstack_blockstorage_volume_v3" "system" {
  for_each = { for name, node in var.nodes : name => node if node.volume != null }

  name        = "${each.key}-system"
  size        = var.flavors[each.value.flavor].disk
  volume_type = each.value.volume
  image_id    = data.openstack_images_image_v2.system.id

  lifecycle {
    ignore_changes = [image_id]
  }
}

resource "openstack_compute_instance_v2" "node" {
  for_each = var.nodes

  name         = each.key
  flavor_name  = each.value.flavor
  image_id     = each.value.volume == null ? data.openstack_images_image_v2.system.id : null
  config_drive = true

  user_data = join("\n", ["#cloud-config", yamlencode({
    hostname                  = each.key
    prefer_fqdn_over_hostname = false
    users = [{
      name                = var.admin_user
      sudo                = "ALL=(ALL) NOPASSWD:ALL"
      shell               = "/bin/bash"
      ssh_authorized_keys = [var.ssh_public_key]
    }]
  })])

  dynamic "block_device" {
    for_each = each.value.volume == null ? [] : [openstack_blockstorage_volume_v3.system[each.key].id]
    content {
      uuid             = block_device.value
      source_type      = "volume"
      destination_type = "volume"
      boot_index       = 0
    }
  }

  network {
    port = openstack_networking_port_v2.node[each.key].id
  }

  lifecycle {
    # Never rebuild a node by surprise.
    ignore_changes = [image_id, user_data]
  }

  depends_on = [openstack_networking_router_interface_v2.cluster]
}

# An address of the lab's network for each node: deploy reaches it through the lab host.
resource "openstack_networking_floatingip_v2" "node" {
  for_each = var.nodes

  pool        = var.external_network
  description = each.key
}

resource "openstack_networking_floatingip_associate_v2" "node" {
  for_each = var.nodes

  floating_ip = openstack_networking_floatingip_v2.node[each.key].address
  port_id     = openstack_networking_port_v2.node[each.key].id

  depends_on = [openstack_networking_router_interface_v2.cluster, openstack_compute_instance_v2.node]
}
