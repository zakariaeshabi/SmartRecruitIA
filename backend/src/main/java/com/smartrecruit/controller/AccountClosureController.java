package com.smartrecruit.controller;

import com.smartrecruit.service.AccountClosure;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/me/closure")
@RequiredArgsConstructor
public class AccountClosureController {
  private final AccountClosure closure;

  public record Request(@NotBlank String action, @NotBlank @Size(max = 72) String password) {}
  public record Confirmation(@NotBlank String action, @NotBlank @Pattern(regexp = "[0-9]{6}") String code) {}

  @PostMapping("/request")
  public Map<String, String> request(@Valid @RequestBody Request input) {
    closure.request(input.action(), input.password());
    return Map.of("message", "Un code valable 10 minutes a été envoyé à votre adresse.");
  }

  @PostMapping("/confirm")
  public Map<String, String> confirm(@Valid @RequestBody Confirmation input) {
    closure.confirm(input.action(), input.code());
    return Map.of("message", "DELETE".equals(input.action())
      ? "Votre compte recruteur a été définitivement supprimé."
      : "Votre compte candidat a été archivé. Votre historique est conservé.");
  }
}
