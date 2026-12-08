package com.smartrecruit.service;

import com.smartrecruit.dto.CandidateRequest;
import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CandidateService {

  private final CandidateRepository repo;
  private final ResumeRepository resumes;
  private final MatchRecordRepository matches;
  private final InterviewRepository interviews;
  private final JobApplicationRepository applications;
  private final Access access;
  private final Events events;

  public List<Candidate> findAll() {
    return access.candidates();
  }

  public Candidate findById(Long id) {
    return access.candidate(id);
  }

  private Map<String, Object> body(CandidateRequest r) {
    Map<String, Object> b = new HashMap<>();
    b.put("fullName", r.fullName());
    b.put("email", r.email());
    b.put("phone", r.phone());
    if (r.status() != null) b.put("status", r.status());
    return b;
  }

  public Candidate create(CandidateRequest r) {
    return save(null, body(r));
  }

  public Candidate update(Long id, CandidateRequest r) {
    return save(id, body(r));
  }

  @Transactional
  public Candidate save(Long id, Map<String, Object> b) {
    Candidate c = id == null ? new Candidate() : findById(id);
    if (id == null) {
      c.setOwnerId(access.id());
      c.setStatus("NEW");
      c.setSource("MANUAL");
    }
    if (b.containsKey("fullName")) c.setFullName(Fields.text(b, "fullName"));
    if (b.containsKey("email")) {
      String e = Fields.text(b, "email");
      c.setEmail(e == null ? null : e.toLowerCase(Locale.ROOT));
    }
    if (b.containsKey("phone")) c.setPhone(Fields.text(b, "phone"));
    if (b.containsKey("location")) c.setLocation(Fields.text(b, "location"));
    if (b.containsKey("jobTitle")) c.setJobTitle(Fields.text(b, "jobTitle"));
    if (b.containsKey("notes")) c.setNotes(Fields.text(b, "notes"));
    if (b.containsKey("experienceYears")) {
      Object n = b.get("experienceYears");
      if (
        n != null &&
        (!(n instanceof Number) ||
          ((Number) n).doubleValue() != ((Number) n).intValue() ||
          ((Number) n).intValue() < 0 ||
          ((Number) n).intValue() > 80)
      ) throw Access.error(400, "Expérience invalide.");
      c.setExperienceYears(n == null ? null : ((Number) n).intValue());
    }
    if (
      "DIRECT".equals(b.get("source")) && !"DIRECT".equals(c.getSource())
    ) throw Access.error(
      400,
      "La source directe est attribuée uniquement aux candidatures du portail."
    );
    if (b.containsKey("source")) c.setSource(
      Fields.allowed(Fields.text(b, "source"), Fields.SOURCES)
    );
    if (b.containsKey("status")) c.setStatus(
      Fields.allowed(Fields.text(b, "status"), Fields.STATUSES)
    );
    Fields.required(c.getFullName(), "Le nom");
    Fields.required(c.getEmail(), "L'email");
    if (
      !c.getEmail().matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") ||
      c.getEmail().length() > 254 ||
      c.getFullName().length() > 160
    ) throw Access.error(400, "Nom ou email invalide.");
    if (
      c.getPhone() != null &&
      (c.getPhone().length() > 30 || !c.getPhone().matches("[0-9+(). -]*"))
    ) throw Access.error(400, "Téléphone invalide.");
    if (
      (c.getLocation() != null && c.getLocation().length() > 160) ||
      (c.getJobTitle() != null && c.getJobTitle().length() > 160)
    ) throw Access.error(400, "Localisation ou intitulé trop long.");
    if (
      repo.existsByOwnerIdAndEmailIgnoreCaseAndIdNot(
        access.id(),
        c.getEmail(),
        id == null ? -1L : id
      )
    ) throw Access.error(
      409,
      "Un candidat avec cet email existe déjà dans votre espace."
    );
    Candidate saved = repo.save(c);
    events.activity(
      access.id(),
      id == null ? "Candidat ajouté" : "Candidat modifié",
      c.getFullName()
    );
    return saved;
  }

  @Transactional
  public Candidate status(Long id, String status) {
    Candidate c = findById(id);
    c.setStatus(Fields.allowed(status, Fields.STATUSES));
    repo.save(c);
    events.activity(
      access.id(),
      "Statut candidat : " + status,
      c.getFullName()
    );
    return c;
  }

  @Transactional
  public void delete(Long id) {
    Candidate c = findById(id);
    if (!applications.findByCandidateId(id).isEmpty()) throw Access.error(
      409,
      "Ce candidat a des candidatures. Archivez-le pour conserver son historique."
    );
    resumes.deleteAll(resumes.findByCandidateId(id));
    matches.deleteAll(
      matches
        .findAll()
        .stream()
        .filter(m -> Objects.equals(m.getCandidateId(), id))
        .toList()
    );
    interviews.deleteAll(
      interviews
        .findAll()
        .stream()
        .filter(i -> Objects.equals(i.getCandidateId(), id))
        .toList()
    );
    repo.delete(c);
    events.activity(access.id(), "Candidat supprimé", c.getFullName());
  }
}
