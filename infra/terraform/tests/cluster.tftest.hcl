run "endpoint" {
  command = plan
  assert {
    condition     = output.endpoint == "https://recette.sr.test:18443"
    error_message = "La sonde et le point d'entrée doivent correspondre."
  }
}
run "reserved_port" {
  command = plan
  variables { port = 5432 }
  expect_failures = [var.port]
}
