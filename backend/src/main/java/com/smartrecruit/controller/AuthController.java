package com.smartrecruit.controller;

import com.smartrecruit.dto.*;
import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.security.JwtService;
import com.smartrecruit.service.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

  private final UserRepository users;
  private final PasswordEncoder encoder;
  private final JwtService jwt;
  private final OtpService otp;

  private String email(String value) {
    return value.trim().toLowerCase(Locale.ROOT);
  }

  private Map<String, Object> session(User u) {
    return Map.of(
      "token",
      jwt.generateToken(u),
      "user",
      u,
      "email",
      u.getEmail(),
      "fullName",
      u.getFullName(),
      "role",
      u.getRole().name()
    );
  }

  @PostMapping("/register")
  @Transactional
  public Map<String, Object> register(@Valid @RequestBody RegisterRequest r) {
    String e = email(r.email());
    if (users.existsByEmailIgnoreCase(e)) throw Access.error(
      409,
      "Cette adresse est déjà utilisée. Connectez-vous ou réinitialisez le mot de passe."
    );
    User u = User.builder()
      .fullName(r.fullName().trim())
      .email(e)
      .password(encoder.encode(r.password()))
      .role(Role.valueOf(r.role()))
      .build();
    users.saveAndFlush(u);
    otp.issue(e, "VERIFY");
    return Map.of("verificationRequired", true, "email", e);
  }

  @PostMapping("/login")
  @Transactional(
    noRollbackFor = org.springframework.web.server.ResponseStatusException.class
  )
  public Map<String, Object> login(@Valid @RequestBody LoginRequest r) {
    User u = users
      .findLockedByEmailIgnoreCase(email(r.email()))
      .orElseThrow(() -> Access.error(401, "Identifiants invalides."));
    if (u.isDisabled()) throw Access.error(
      401,
      "Compte désactivé. Contactez le responsable du projet."
    );
    var now = LocalDateTime.now();
    if (u.getLockedUntil() != null) {
      if (u.getLockedUntil().isAfter(now)) {
        long minutes = (Duration.between(now, u.getLockedUntil()).toSeconds() / 60) + 1;
        throw Access.error(429, "Connexion temporairement bloquée. Réessayez dans "
          + minutes + (minutes == 1 ? " minute." : " minutes.") + " Vous pouvez réinitialiser votre mot de passe.");
      }
      // After the lock expires, start a fresh attempt window.
      u.setFailedLogins(0);
      u.setLockedUntil(null);
    }
    if (!encoder.matches(r.password(), u.getPassword())) {
      u.setFailedLogins(u.getFailedLogins() + 1);
      if (u.getFailedLogins() >= 5) {
        u.setLockedUntil(now.plusMinutes(15));
        throw Access.error(429, "Connexion temporairement bloquée pendant 15 minutes. Vous pouvez réinitialiser votre mot de passe.");
      }
      throw Access.error(401, "Identifiants invalides.");
    }
    if (!u.isEmailVerified()) throw Access.error(
      403,
      "Vérifiez votre email avec le code reçu avant de vous connecter."
    );
    u.setFailedLogins(0);
    u.setLockedUntil(null);
    users.save(u);
    return session(u);
  }

  public record Code(
    @NotBlank @jakarta.validation.constraints.Email String email,
    @NotBlank String code
  ) {}

  public record Email(
    @NotBlank @jakarta.validation.constraints.Email String email
  ) {}

  public record Reset(
    @NotBlank @jakarta.validation.constraints.Email String email,
    @NotBlank String code,
    @Size(min = 10, max = 72) @NotBlank String password
  ) {}

  @PostMapping("/verify")
  public Map<String, Object> verify(@Valid @RequestBody Code r) {
    String e = email(r.email());
    otp.consume(e, "VERIFY", r.code());
    User u = users
      .findByEmailIgnoreCase(e)
      .filter(account -> !account.isDisabled())
      .orElseThrow(() -> Access.error(400, "Vérification impossible."));
    u.setEmailVerified(true);
    users.save(u);
    return session(u);
  }

  @PostMapping("/resend")
  public Map<String, String> resend(@Valid @RequestBody Email r) {
    String e = email(r.email());
    users
      .findByEmailIgnoreCase(e)
      .filter(u -> !u.isEmailVerified() && !u.isDisabled())
      .ifPresent(u -> otp.issue(e, "VERIFY"));
    return Map.of(
      "message",
      "Si une vérification est nécessaire, un code a été envoyé."
    );
  }

  @PostMapping("/forgot")
  public Map<String, String> forgot(@Valid @RequestBody Email r) {
    String e = email(r.email());
    users
      .findByEmailIgnoreCase(e)
      .filter(account -> !account.isDisabled())
      .ifPresent(u -> otp.issue(e, "RESET"));
    return Map.of(
      "message",
      "Si le compte existe, un code de réinitialisation a été envoyé."
    );
  }

  @PostMapping("/reset")
  public Map<String, String> reset(@Valid @RequestBody Reset r) {
    String e = email(r.email());
    otp.consume(e, "RESET", r.code());
    User u = users
      .findByEmailIgnoreCase(e)
      .filter(account -> !account.isDisabled())
      .orElseThrow(() -> Access.error(400, "Réinitialisation impossible."));
    u.setPassword(encoder.encode(r.password()));
    u.setEmailVerified(true);
    u.setFailedLogins(0);
    u.setLockedUntil(null);
    u.setTokenVersion(u.getTokenVersion() + 1);
    users.save(u);
    return Map.of("message", "Mot de passe modifié. Connectez-vous.");
  }
}
