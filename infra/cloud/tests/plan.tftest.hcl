mock_provider "openstack" {}
variables {
  external_network_id = "11111111-1111-4111-8111-111111111111"
  ubuntu_image_id     = "22222222-2222-4222-8222-222222222222"
  pool                = "public"
  flavor              = "lab"
  operator            = "192.0.2.10/32"
  keypair             = "test-only"
}
run "topology" {
  command = plan
  assert {
    condition     = toset(module.platform.ports) == toset([22, 443]) && module.platform.disk == 64
    error_message = "Vérifier les règles entrantes et le stockage."
  }
}
run "reject_public_management" {
  command = plan
  variables { operator = "0.0.0.0/0" }
  expect_failures = [var.operator]
}
