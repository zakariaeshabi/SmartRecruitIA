package com.smartrecruit.controller;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.service.*;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class InterviewController {

  private final InterviewRepository repo;
  private final UserRepository users;
  private final Access access;
  private final JobApplicationRepository apps;
  private final Events events;

  @GetMapping("/interviews")
  public List<Interview> all() {
    return repo.findByOwnerIdOrderByStartsAtAsc(access.id());
  }

  private LocalDateTime requestedStart(Map<String, Object> body) {
    String value = Fields.text(body, "startsAt");
    Fields.required(value, "La date de l’entretien");
    LocalDateTime start;
    try {
      start = LocalDateTime.parse(value);
    } catch (java.time.format.DateTimeParseException ex) {
      throw Access.error(400, "Date ou heure d’entretien invalide.");
    }
    if (!start.isAfter(LocalDateTime.now()))
      throw Access.error(400, "La date de l’entretien doit être dans le futur.");
    return start;
  }

  private void lockCalendar() {
    // The first appointment has no row to lock. Serialize slot checks per recruiter.
    users.findLockedById(access.id()).orElseThrow(() -> Access.error(401, "Session expirée."));
  }

  private void checkSlot(LocalDateTime start, Long excludedId) {
    boolean overlaps = all().stream().anyMatch(i ->
      !Objects.equals(i.getId(), excludedId) && !"CANCELLED".equals(i.getStatus()) &&
      i.getStartsAt() != null && Math.abs(Duration.between(i.getStartsAt(), start).toMinutes()) < 60
    );
    if (overlaps) throw Access.error(409, "Ce créneau chevauche un autre entretien.");
  }

  private void requireActive(Interview i) {
    if ("CANCELLED".equals(i.getStatus()))
      throw Access.error(409, "Cet entretien a été annulé. Proposez un nouvel entretien.");
  }

  @PostMapping("/interviews")
  @Transactional
  public Interview propose(@RequestBody Map<String, Object> b) {
    Long offerId = Fields.id(b, "offerId"),
      candidateId = Fields.id(b, "candidateId");
    JobOffer o = access.offer(offerId);
    Candidate c = access.candidate(candidateId);
    LocalDateTime start = requestedStart(b);
    lockCalendar();
    checkSlot(start, null);
    var a = apps
      .findByOfferIdAndCandidateId(offerId, candidateId)
      .orElseThrow(() ->
        Access.error(
          409,
          "Associez d'abord le candidat à cette offre depuis Candidatures."
        )
      );
    if (
      List.of("REJECTED", "ARCHIVED").contains(a.getStatus())
    ) throw Access.error(409, "Cette candidature n'est plus active.");
    Interview i = new Interview();
    i.setOfferId(offerId);
    i.setCandidateId(candidateId);
    i.setOwnerId(access.id());
    i.setApplicationId(a.getId());
    i.setStartsAt(start);
    i.setNotes(Fields.text(b, "notes"));
    repo.save(i);
    a.setStatus("INTERVIEW");
    a.setUpdatedAt(LocalDateTime.now());
    apps.save(a);
    events.notify(
      c.getAccountId(),
      "Entretien proposé pour « " +
        o.getTitle() +
        " » le " +
        start +
        ". Confirmez dans votre espace."
    );
    events.activity(
      access.id(),
      "Entretien proposé",
      c.getFullName() + " — " + o.getTitle()
    );
    return i;
  }

  @PutMapping("/interviews/{id}")
  @Transactional
  public Interview reschedule(
    @PathVariable Long id,
    @RequestBody Map<String, Object> b
  ) {
    lockCalendar();
    Interview i = owned(id);
    requireActive(i);
    LocalDateTime start = requestedStart(b);
    checkSlot(start, id);
    i.setStartsAt(start);
    i.setStatus("PROPOSED");
    i.setCandidateReply(null);
    repo.save(i);
    if (i.getApplicationId() != null) apps
      .findById(i.getApplicationId())
      .ifPresent(a ->
        events.notify(
          a.getAccountId(),
          "Nouveau créneau d'entretien proposé : " + start
        )
      );
    events.activity(access.id(), "Entretien replanifié", "Entretien #" + id);
    return i;
  }

  private Interview owned(Long id) {
    return repo
      .findLockedById(id)
      .filter(i -> Objects.equals(i.getOwnerId(), access.id()))
      .orElseThrow(() -> Access.error(404, "Entretien introuvable."));
  }

  @PostMapping("/interviews/{id}/confirm")
  @Transactional
  public Interview confirm(@PathVariable Long id) {
    Interview i = owned(id);
    requireActive(i);
    if (i.getApplicationId() == null)
      throw Access.error(409, "Candidature associée introuvable.");
    if (i.getStartsAt() == null || !i.getStartsAt().isAfter(LocalDateTime.now()))
      throw Access.error(409, "Cet entretien n’accepte plus de confirmation.");
    var a = apps
      .findById(i.getApplicationId())
      .orElseThrow(() ->
        Access.error(409, "Candidature associée introuvable.")
      );
    if (a.getAccountId() != null) throw Access.error(
      409,
      "Le candidat confirme sa disponibilité depuis son espace."
    );
    i.setStatus("CONFIRMED");
    return repo.save(i);
  }

  @DeleteMapping("/interviews/{id}")
  @Transactional
  public Map<String, String> cancel(@PathVariable Long id) {
    Interview i = owned(id);
    if ("CANCELLED".equals(i.getStatus())) return Map.of("message", "Entretien annulé.");
    i.setStatus("CANCELLED");
    repo.save(i);
    if (i.getApplicationId() != null) apps
      .findById(i.getApplicationId())
      .ifPresent(a ->
        events.notify(
          a.getAccountId(),
          "L'entretien du " + i.getStartsAt() + " a été annulé."
        )
      );
    return Map.of("message", "Entretien annulé.");
  }

  @GetMapping("/candidate/interviews")
  public List<Map<String, Object>> candidateInterviews() {
    Set<Long> mine = new HashSet<>();
    apps.findByAccountId(access.id()).forEach(a -> mine.add(a.getId()));
    if (mine.isEmpty()) return List.of();
    return repo
      .findByApplicationIdInOrderByStartsAtAsc(mine)
      .stream()
      .map(i -> {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", i.getId());
        m.put("startsAt", i.getStartsAt());
        m.put("status", i.getStatus());
        m.put("candidateReply", i.getCandidateReply());
        m.put("offerId", i.getOfferId());
        m.put("applicationId", i.getApplicationId());
        return m;
      })
      .toList();
  }

  @PostMapping("/candidate/interviews/{id}/respond")
  @Transactional
  public Map<String, String> respond(
    @PathVariable Long id,
    @RequestBody Map<String, String> b
  ) {
    Interview i = repo
      .findLockedById(id)
      .filter(row -> row.getApplicationId() != null)
      .orElseThrow(() -> Access.error(404, "Entretien introuvable."));
    var a = apps
      .findById(i.getApplicationId())
      .filter(x -> Objects.equals(x.getAccountId(), access.id()))
      .orElseThrow(() -> Access.error(404, "Entretien introuvable."));
    if (
      "CANCELLED".equals(i.getStatus()) ||
      i.getStartsAt() == null || !i.getStartsAt().isAfter(LocalDateTime.now())
    ) throw Access.error(409, "Cet entretien n'accepte plus de réponse.");
    String status = Fields.allowed(
      b.get("status"),
      List.of("CONFIRMED", "RESCHEDULE_REQUESTED")
    );
    String message = b.get("message");
    if (message != null && message.length() > 2000) throw Access.error(
      400,
      "Message trop long."
    );
    if (
      "RESCHEDULE_REQUESTED".equals(status) &&
      (message == null || message.isBlank())
    ) throw Access.error(400, "Indiquez vos disponibilités.");
    i.setStatus(status);
    i.setCandidateReply(message);
    repo.save(i);
    events.notify(
      a.getOwnerId(),
      access.user().getFullName() +
        " : " +
        ("CONFIRMED".equals(status)
          ? "entretien confirmé"
          : "demande de nouveau créneau — " + message)
    );
    events.activity(
      access.id(),
      "Réponse entretien : " + status,
      "Entretien #" + id
    );
    return Map.of("message", "Votre réponse est enregistrée.");
  }
}
