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
  private final Access access;
  private final JobApplicationRepository apps;
  private final Events events;

  @GetMapping("/interviews")
  public List<Interview> all() {
    return repo
      .findAllByOrderByStartsAtAsc()
      .stream()
      .filter(i -> Objects.equals(i.getOwnerId(), access.id()))
      .toList();
  }

  @PostMapping("/interviews")
  @Transactional
  public Interview propose(@RequestBody Map<String, Object> b) {
    Long offerId = Fields.id(b, "offerId"),
      candidateId = Fields.id(b, "candidateId");
    JobOffer o = access.offer(offerId);
    Candidate c = access.candidate(candidateId);
    LocalDateTime start = LocalDateTime.parse(Fields.text(b, "startsAt"));
    if (!start.isAfter(LocalDateTime.now())) throw Access.error(
      400,
      "La date doit être dans le futur (heure locale du serveur)."
    );
    if (
      all()
        .stream()
        .anyMatch(
          i ->
            !"CANCELLED".equals(i.getStatus()) &&
            Math.abs(Duration.between(i.getStartsAt(), start).toMinutes()) < 60
        )
    ) throw Access.error(409, "Ce créneau chevauche un autre entretien.");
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
  public Interview reschedule(
    @PathVariable Long id,
    @RequestBody Map<String, Object> b
  ) {
    Interview i = owned(id);
    LocalDateTime start = LocalDateTime.parse(Fields.text(b, "startsAt"));
    if (!start.isAfter(LocalDateTime.now())) throw Access.error(
      400,
      "Le créneau doit être dans le futur."
    );
    if (
      all()
        .stream()
        .anyMatch(
          x ->
            !Objects.equals(x.getId(), id) &&
            !"CANCELLED".equals(x.getStatus()) &&
            Math.abs(Duration.between(x.getStartsAt(), start).toMinutes()) < 60
        )
    ) throw Access.error(409, "Chevauchement avec un autre entretien.");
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
      .findById(id)
      .filter(i -> Objects.equals(i.getOwnerId(), access.id()))
      .orElseThrow(() -> Access.error(404, "Entretien introuvable."));
  }

  @PostMapping("/interviews/{id}/confirm")
  public Interview confirm(@PathVariable Long id) {
    Interview i = owned(id);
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
  public Map<String, String> cancel(@PathVariable Long id) {
    Interview i = owned(id);
    i.setStatus("CANCELLED");
    repo.save(i);
    apps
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
    return repo
      .findAllByOrderByStartsAtAsc()
      .stream()
      .filter(i -> mine.contains(i.getApplicationId()))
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
  public Map<String, String> respond(
    @PathVariable Long id,
    @RequestBody Map<String, String> b
  ) {
    Interview i = repo
      .findById(id)
      .orElseThrow(() -> Access.error(404, "Entretien introuvable."));
    var a = apps
      .findById(i.getApplicationId())
      .filter(x -> Objects.equals(x.getAccountId(), access.id()))
      .orElseThrow(() -> Access.error(404, "Entretien introuvable."));
    if (
      "CANCELLED".equals(i.getStatus()) ||
      !i.getStartsAt().isAfter(LocalDateTime.now())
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
