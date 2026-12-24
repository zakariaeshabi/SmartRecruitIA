variable "python" { type = string }
variable "port" { type = number }

resource "terraform_data" "k3s" {
  input = {
    python = var.python
    port   = var.port
    image  = "rancher/k3s:v1.35.3-k3s1"
  }
  triggers_replace = [filesha256("${path.module}/cluster.py"), var.port, var.python]

  provisioner "local-exec" {
    interpreter = [self.input.python, "${path.module}/cluster.py", "create", self.id, self.input.image]
    command     = tostring(self.input.port)
  }
  provisioner "local-exec" {
    when        = destroy
    interpreter = [self.input.python, "${path.module}/cluster.py", "delete", self.id, self.input.image]
    command     = tostring(self.input.port)
  }
}
output "endpoint" {
  value = "https://recette.sr.test:${var.port}"
}
