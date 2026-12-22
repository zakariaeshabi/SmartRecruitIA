package com.smartrecruit.controller;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.service.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class MeController {

  private final org.springframework.jdbc.core.JdbcTemplate jdbc;
  private final Access access;
  private final PortalService portal;
  private final UserRepository users;
  private final OtpService otp;
  private final PasswordEncoder encoder;
  private final NoticeRepository notices;
  private final AuditEventRepository activities;

  private final Conversation conversation;

  public record Question(@NotEmpty @Size(max = 20) List<Map<String, String>> messages) {}

  @PostMapping("/me/assistant/chat")
  public Map<String, String> general(@Valid @RequestBody Question input) {
    return Map.of("reply", conversation.general(access.user().getRole(), input.messages()));
  }

  @GetMapping("/health")
  public Map<String, String> health() {
    try {
      jdbc.queryForObject("SELECT 1", Integer.class);
      return Map.of("status", "UP", "service", "smartrecruit-api");
    } catch (Exception e) {
      throw Access.error(503, "Base de données indisponible.");
    }
  }

  @GetMapping("/me")
  public User me() {
    return access.user();
  }

  public record Profile(
    @NotBlank @Size(max = 160) String fullName,
    @Size(max = 80) String firstName,
    @Size(max = 80) String lastName,
    @Size(max = 30) String phone,
    @Size(max = 160) String jobTitle,
    @Size(max = 160) String company,
    @Size(max = 160) String location,
    @Size(max = 2000000) String avatar,
    @Size(max = 10000) String skills,
    @Size(max = 20000) String education,
    @Size(max = 20000) String experience,
    @Size(max = 10000) String bio
  ) {}

  @PutMapping("/me")
  public User update(@Valid @RequestBody Profile p) {
    User u = access.user();
    if (
      p.avatar() != null &&
      !p.avatar().isBlank() &&
      !p.avatar().matches("data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+")
    ) throw Access.error(400, "Photo PNG, JPEG ou WebP requise.");
    u.setFullName(p.fullName().trim());
    u.setFirstName(p.firstName());
    u.setLastName(p.lastName());
    u.setPhone(p.phone());
    u.setJobTitle(p.jobTitle());
    u.setCompany(p.company());
    u.setLocation(p.location());
    u.setAvatar(p.avatar());
    u.setSkills(p.skills());
    u.setEducation(p.education());
    u.setExperience(p.experience());
    u.setBio(p.bio());
    users.save(u);
    portal.syncShares(u);
    return u;
  }

  public record Preferences(
    @Pattern(regexp = "light|dark|system") @NotBlank String theme,
    boolean notificationsEnabled,
    boolean compactView
  ) {}

  @PutMapping("/me/preferences")
  public User preferences(@Valid @RequestBody Preferences p) {
    User u = access.user();
    u.setTheme(p.theme());
    u.setNotificationsEnabled(p.notificationsEnabled());
    u.setCompactView(false);
    return users.save(u);
  }

  public record Password(
    @NotBlank String currentPassword,
    @Size(min = 10, max = 72) @NotBlank String newPassword
  ) {}

  @PutMapping("/me/password")
  public Map<String, String> password(@Valid @RequestBody Password p) {
    User u = access.user();
    if (
      !encoder.matches(p.currentPassword(), u.getPassword())
    ) throw Access.error(400, "Mot de passe actuel incorrect.");
    u.setPassword(encoder.encode(p.newPassword()));
    u.setFailedLogins(0);
    u.setLockedUntil(null);
    u.setTokenVersion(u.getTokenVersion() + 1);
    users.save(u);
    return Map.of("message", "Mot de passe modifié. Reconnectez-vous.");
  }

  @PostMapping("/me/email")
  public Map<String, String> email(@Valid @RequestBody AuthController.Email p) {
    User u = access.user();
    String e = p.email().trim().toLowerCase(Locale.ROOT);
    if (users.existsByEmailIgnoreCase(e)) throw Access.error(
      409,
      "Adresse déjà utilisée."
    );
    otp.issue(e, "EMAIL_" + u.getId());
    u.setPendingEmail(e);
    users.save(u);
    return Map.of("message", "Code envoyé à la nouvelle adresse.");
  }

  @PostMapping("/me/email/verify")
  public Map<String, String> verifyEmail(
    @Valid @RequestBody AuthController.Code p
  ) {
    User u = access.user();
    if (
      !Objects.equals(
        u.getPendingEmail(),
        p.email().trim().toLowerCase(Locale.ROOT)
      )
    ) throw Access.error(400, "Adresse non attendue.");
    otp.consume(u.getPendingEmail(), "EMAIL_" + u.getId(), p.code());
    u.setEmail(u.getPendingEmail());
    u.setPendingEmail(null);
    u.setTokenVersion(u.getTokenVersion() + 1);
    users.save(u);
    portal.syncShares(u);
    return Map.of("message", "Email modifié. Reconnectez-vous.");
  }

  @PostMapping("/me/logout")
  public Map<String, String> logout() {
    User u = access.user();
    u.setTokenVersion(u.getTokenVersion() + 1);
    users.save(u);
    return Map.of("message", "Session révoquée.");
  }

  @GetMapping("/notifications")
  public List<Notice> notifications() {
    return notices.findTop100ByUserIdOrderByCreatedAtDesc(access.id());
  }

  @PutMapping("/notifications/{id}/read")
  public Notice read(@PathVariable Long id) {
    Notice n = notices
      .findById(id)
      .filter(x -> Objects.equals(x.getUserId(), access.id()))
      .orElseThrow(() -> Access.error(404, "Notification introuvable."));
    n.setRead(true);
    return notices.save(n);
  }

  @GetMapping("/activity")
  public List<AuditEvent> activity() {
    return activities.findTop100ByUserIdOrderByCreatedAtDesc(access.id());
  }
}
