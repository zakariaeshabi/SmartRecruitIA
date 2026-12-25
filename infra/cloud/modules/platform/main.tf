terraform {
  required_providers {
    openstack = { source = "terraform-provider-openstack/openstack", version = ">= 3.6.0" }
  }
}
variable "name" { type = string }
variable "external" { type = string }
variable "pool" { type = string }
variable "image" { type = string }
variable "flavor" { type = string }
variable "keypair" { type = string }
variable "operator" { type = string }

resource "openstack_networking_network_v2" "lab" {
  name = "${var.name}-net"
}
resource "openstack_networking_subnet_v2" "lab" {
  network_id = openstack_networking_network_v2.lab.id
  name       = "${var.name}-nodes"
  cidr       = "10.79.1.0/24"
  ip_version = 4
}
resource "openstack_networking_router_v2" "lab" {
  name                = "${var.name}-router"
  external_network_id = var.external
}
resource "openstack_networking_router_interface_v2" "lab" {
  router_id = openstack_networking_router_v2.lab.id
  subnet_id = openstack_networking_subnet_v2.lab.id
}
resource "openstack_networking_secgroup_v2" "lab" {
  name = "${var.name}-admin"
}
resource "openstack_networking_secgroup_rule_v2" "inbound" {
  for_each          = { ssh = 22, https = 443 }
  security_group_id = openstack_networking_secgroup_v2.lab.id
  direction         = "ingress"
  ethertype         = "IPv4"
  protocol          = "tcp"
  port_range_min    = each.value
  port_range_max    = each.value
  remote_ip_prefix  = var.operator
}
resource "openstack_networking_port_v2" "node" {
  name               = "${var.name}-nic"
  network_id         = openstack_networking_network_v2.lab.id
  security_group_ids = [openstack_networking_secgroup_v2.lab.id]
  fixed_ip {
    subnet_id = openstack_networking_subnet_v2.lab.id
  }
}
resource "openstack_networking_floatingip_v2" "lab" {
  depends_on = [openstack_networking_router_interface_v2.lab]
  pool       = var.pool
  port_id    = openstack_networking_port_v2.node.id
}
resource "openstack_compute_instance_v2" "node" {
  depends_on   = [openstack_networking_floatingip_v2.lab]
  name         = "${var.name}-k3s"
  flavor_name  = var.flavor
  key_pair     = var.keypair
  config_drive = true
  user_data    = <<-CLOUD
    #cloud-config
    ssh_pwauth: false
    runcmd:
      - [sh, -c, 'echo SR_HOST $(cat /etc/ssh/ssh_host_ed25519_key.pub) > /dev/console']
  CLOUD
  network {
    port = openstack_networking_port_v2.node.id
  }
  block_device {
    uuid                  = var.image
    source_type           = "image"
    destination_type      = "volume"
    volume_size           = 64
    boot_index            = 0
    delete_on_termination = true
  }
}
output "address" { value = openstack_networking_floatingip_v2.lab.address }
output "server" { value = openstack_compute_instance_v2.node.id }
output "ports" { value = [for rule in openstack_networking_secgroup_rule_v2.inbound : rule.port_range_min] }
output "disk" { value = one(openstack_compute_instance_v2.node.block_device).volume_size }
