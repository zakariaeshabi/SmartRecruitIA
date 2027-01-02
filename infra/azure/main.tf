variable "subscription" { type = string }
variable "region" { type = string }
variable "zone" { type = string }
variable "label" { type = string }
variable "key" { type = string }
variable "operator" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.operator)) && endswith(var.operator, "/32")
    error_message = "Une seule adresse IPv4 est autorisée pour SSH."
  }
}
variable "size" {
  type    = string
  default = "Standard_B2as_v2"
  validation {
    condition     = contains(["Standard_B2as_v2", "Standard_B2s_v2"], var.size)
    error_message = "Taille de démonstration uniquement."
  }
}
locals {
  tags = { application = "SmartRecruitIA", environment = "emsi-demo", managedBy = "terraform" }
}
resource "azurerm_resource_group" "demo" {
  name     = "rg-${var.label}"
  location = var.region
  tags     = local.tags
  lifecycle { prevent_destroy = true }
}
resource "azurerm_virtual_network" "demo" {
  name                = "vnet-sr"
  location            = azurerm_resource_group.demo.location
  resource_group_name = azurerm_resource_group.demo.name
  address_space       = ["10.75.0.0/16"]
  tags                = local.tags
}
resource "azurerm_subnet" "demo" {
  name                            = "nodes"
  resource_group_name             = azurerm_resource_group.demo.name
  virtual_network_name            = azurerm_virtual_network.demo.name
  address_prefixes                = ["10.75.1.0/24"]
  default_outbound_access_enabled = false
}
resource "azurerm_network_security_group" "demo" {
  name                = "nsg-sr"
  location            = azurerm_resource_group.demo.location
  resource_group_name = azurerm_resource_group.demo.name
  tags                = local.tags
  security_rule {
    name                       = "HTTPS-and-ACME"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_ranges    = ["443", "80"]
    source_address_prefix      = "Internet"
    destination_address_prefix = "*"
  }
  security_rule {
    name                       = "SSH-from-operator"
    priority                   = 110
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_range     = "22"
    source_address_prefix      = var.operator
    destination_address_prefix = "*"
  }
}
resource "azurerm_public_ip" "demo" {
  name                = "pip-sr"
  location            = azurerm_resource_group.demo.location
  resource_group_name = azurerm_resource_group.demo.name
  allocation_method   = "Static"
  sku                 = "Standard"
  zones               = [var.zone]
  domain_name_label   = var.label
  tags                = local.tags
}
resource "azurerm_network_interface" "demo" {
  name                = "nic-sr"
  location            = azurerm_resource_group.demo.location
  resource_group_name = azurerm_resource_group.demo.name
  tags                = local.tags
  ip_configuration {
    name                          = "primary"
    subnet_id                     = azurerm_subnet.demo.id
    private_ip_address_allocation = "Dynamic"
    public_ip_address_id          = azurerm_public_ip.demo.id
  }
}
resource "azurerm_network_interface_security_group_association" "demo" {
  network_interface_id      = azurerm_network_interface.demo.id
  network_security_group_id = azurerm_network_security_group.demo.id
}
resource "azurerm_linux_virtual_machine" "demo" {
  name                            = "sr-k3s"
  resource_group_name             = azurerm_resource_group.demo.name
  location                        = azurerm_resource_group.demo.location
  zone                            = var.zone
  size                            = var.size
  tags                            = local.tags
  admin_username                  = "sradmin"
  disable_password_authentication = true
  network_interface_ids           = [azurerm_network_interface.demo.id]
  depends_on                      = [azurerm_network_interface_security_group_association.demo]
  admin_ssh_key {
    username   = "sradmin"
    public_key = var.key
  }
  os_disk {
    name                 = "sr-ubuntu-data"
    caching              = "ReadWrite"
    storage_account_type = "StandardSSD_LRS"
    disk_size_gb         = 64
  }
  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }
  lifecycle { prevent_destroy = true }
}
# The VM region doesn't support DevTestLab schedules. A single Consumption
# workflow can only deallocate this VM. No secret or user credential is stored.
resource "azurerm_logic_app_workflow" "night" {
  name                = "sr-night-stop"
  location            = "germanywestcentral"
  resource_group_name = azurerm_resource_group.demo.name
  identity { type = "SystemAssigned" }
  tags = local.tags
}
resource "azurerm_role_definition" "night" {
  name              = "${var.label}-deallocate"
  scope             = azurerm_resource_group.demo.id
  assignable_scopes = [azurerm_resource_group.demo.id]
  permissions {
    actions = ["Microsoft.Compute/virtualMachines/deallocate/action"]
  }
}
resource "azurerm_role_assignment" "night" {
  scope                            = azurerm_linux_virtual_machine.demo.id
  role_definition_id               = azurerm_role_definition.night.role_definition_resource_id
  principal_id                     = azurerm_logic_app_workflow.night.identity[0].principal_id
  skip_service_principal_aad_check = true
}
resource "azurerm_logic_app_trigger_recurrence" "night" {
  name         = "DailyUTC"
  logic_app_id = azurerm_logic_app_workflow.night.id
  frequency    = "Hour"
  interval     = 24
  start_time   = "2027-01-01T04:00:00Z"
  depends_on   = [azurerm_role_assignment.night]
}
resource "azurerm_logic_app_action_custom" "stop" {
  name         = "Deallocate"
  logic_app_id = azurerm_logic_app_workflow.night.id
  body = jsonencode({
    type = "Http"
    inputs = {
      method         = "POST"
      uri            = "https://management.azure.com${azurerm_linux_virtual_machine.demo.id}/deallocate?api-version=2024-07-01"
      authentication = { type = "ManagedServiceIdentity", audience = "https://management.azure.com/" }
    }
    runAfter = {}
  })
  depends_on = [azurerm_logic_app_trigger_recurrence.night]
}
output "fqdn" { value = azurerm_public_ip.demo.fqdn }
output "ip" { value = azurerm_public_ip.demo.ip_address }
output "group" { value = azurerm_resource_group.demo.name }
