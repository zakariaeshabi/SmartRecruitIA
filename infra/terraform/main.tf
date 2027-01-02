terraform {
  required_version = ">= 1.10, < 2.0"
}
variable "python" {
  type    = string
  default = "python3"
}
variable "port" {
  type    = number
  default = 18443
  validation {
    condition     = var.port == 18443
    error_message = "Le laboratoire utilise uniquement le port local 18443."
  }
}
module "cluster" {
  source = "./modules/cluster"
  python = var.python
  port   = var.port
}
output "endpoint" {
  value = module.cluster.endpoint
}
