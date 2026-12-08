package com.smartrecruit.service;

import com.smartrecruit.dto.JobOfferRequest;
import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class JobOfferService {

  private final JobOfferRepository repo;
  private final JobApplicationRepository apps;
  private final MatchRecordRepository matches;
  private final InterviewRepository interviews;
  private final FavoriteRepository favorites;
  private final Access access;
  private final Events events;

  public List<JobOffer> findAll() {
    return access.offers();
  }

  public JobOffer findById(Long id) {
    return access.offer(id);
  }

  private Map<String, Object> body(JobOfferRequest r) {
    Map<String, Object> b = new HashMap<>();
    b.put("title", r.title());
    b.put("description", r.description());
    b.put("requiredSkills", r.requiredSkills());
    b.put("location", r.location());
    if (r.status() != null) b.put("status", r.status());
    return b;
  }

  public JobOffer create(JobOfferRequest r) {
    return save(null, body(r));
  }

  public JobOffer update(Long id, JobOfferRequest r) {
    return save(id, body(r));
  }

  @Transactional
  public JobOffer save(Long id, Map<String, Object> b) {
    JobOffer o = id == null ? new JobOffer() : findById(id);
    if (id == null) {
      o.setOwnerId(access.id());
      o.setStatus("DRAFT");
    }
    if (b.containsKey("title")) o.setTitle(Fields.text(b, "title"));
    if (b.containsKey("description")) o.setDescription(
      Fields.text(b, "description")
    );
    if (b.containsKey("requiredSkills")) o.setRequiredSkills(
      Fields.text(b, "requiredSkills")
    );
    if (b.containsKey("location")) o.setLocation(Fields.text(b, "location"));
    if (b.containsKey("department")) o.setDepartment(
      Fields.text(b, "department")
    );
    if (b.containsKey("contractType")) o.setContractType(
      Fields.text(b, "contractType")
    );
    if (b.containsKey("workMode")) o.setWorkMode(Fields.text(b, "workMode"));
    if (b.containsKey("status")) o.setStatus(
      Fields.allowed(
        Fields.text(b, "status"),
        List.of("DRAFT", "OPEN", "CLOSED", "ARCHIVED")
      )
    );
    for (String field : List.of(
      "location",
      "department",
      "contractType",
      "workMode"
    )) {
      String value = Fields.text(b, field);
      if (value != null && value.length() > 200) throw Access.error(
        400,
        "Champ trop long : " + field
      );
    }
    Fields.required(o.getTitle(), "Le titre");
    if (o.getTitle().length() > 200) throw Access.error(
      400,
      "Titre trop long."
    );
    if ("OPEN".equals(o.getStatus())) {
      Fields.required(o.getDescription(), "La description");
      Fields.required(o.getRequiredSkills(), "Les compétences");
    }
    JobOffer saved = repo.save(o);
    events.activity(
      access.id(),
      id == null ? "Offre créée" : "Offre mise à jour",
      o.getTitle()
    );
    return saved;
  }

  @Transactional
  public JobOffer duplicate(Long id) {
    JobOffer src = findById(id);
    Map<String, Object> b = new HashMap<>();
    b.put("title", src.getTitle() + " (copie)");
    b.put("description", src.getDescription());
    b.put("requiredSkills", src.getRequiredSkills());
    b.put("location", src.getLocation());
    b.put("department", src.getDepartment());
    b.put("contractType", src.getContractType());
    b.put("workMode", src.getWorkMode());
    return save(null, b);
  }

  @Transactional
  public void delete(Long id) {
    JobOffer o = findById(id);
    if (apps.countByOfferId(id) > 0) throw Access.error(
      409,
      "Cette offre a des candidatures. Archivez-la pour conserver l'historique."
    );
    matches.deleteAll(
      matches
        .findAll()
        .stream()
        .filter(m -> Objects.equals(m.getOfferId(), id))
        .toList()
    );
    interviews.deleteAll(
      interviews
        .findAll()
        .stream()
        .filter(i -> Objects.equals(i.getOfferId(), id))
        .toList()
    );
    favorites.deleteAll(
      favorites
        .findAll()
        .stream()
        .filter(f -> Objects.equals(f.getOfferId(), id))
        .toList()
    );
    repo.delete(o);
    events.activity(access.id(), "Offre supprimée", o.getTitle());
  }
}
