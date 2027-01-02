terraform {
  required_version = ">= 1.10, < 2.0"
  required_providers {
    openstack = { source = "terraform-provider-openstack/openstack", version = "3.6.0" }
  }
  backend "http" {
    lock_method   = "LOCK"
    unlock_method = "UNLOCK"
  }
}
provider "openstack" {}
variable "external_network_id" { type = string }
variable "pool" { type = string }
variable "ubuntu_image_id" { type = string }
variable "flavor" { type = string }
variable "keypair" { type = string }
variable "operator" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.operator)) && endswith(var.operator, "/32")
    error_message = "Une adresse IPv4 opérateur unique est requise."
  }
}
module "platform" {
  source   = "./modules/platform"
  name     = "sr-emsi"
  external = var.external_network_id
  pool     = var.pool
  image    = var.ubuntu_image_id
  flavor   = var.flavor
  keypair  = var.keypair
  operator = var.operator
}
output "address" { value = module.platform.address }
output "server" { value = module.platform.server }
