package com.smartrecruit.service;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import java.time.LocalDateTime;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PortalService {

  private final UserRepository users;
  private final Access access;
  private final CandidateRepository candidates;
  private final JobOfferRepository offers;
  private final JobApplicationRepository apps;
  private final ResumeRepository resumes;
  private final ResumeService resumeService;
  private final Events events;
  private final MatchRecordRepository matches;

  @Transactional
  public Candidate self() {
    User u = users
      .findLockedById(access.id())
      .orElseThrow(() -> Access.error(401, "Compte introuvable."));
    return selfFor(u);
  }

  private Candidate selfFor(User u) {
    Candidate c = candidates
      .findByAccountIdAndOwnerIdIsNull(u.getId())
      .orElseGet(Candidate::new);
    c.setAccountId(u.getId());
    c.setFullName(u.getFullName());
    c.setEmail(u.getEmail());
    c.setPhone(u.getPhone());
    c.setLocation(u.getLocation());
    c.setJobTitle(u.getJobTitle());
    c.setSource("DIRECT");
    return candidates.save(c);
  }

  /** A profile becomes visible only to the recruiter explicitly chosen by its owner. */
  @Transactional
  public Candidate share(Long recruiterId) {
    User account = users.findLockedById(access.id()).orElseThrow(() -> Access.error(401, "Compte introuvable."));
    if (account.getRole() != Role.CANDIDATE) throw Access.error(403, "Espace candidat requis.");
    User recruiter = users.findById(recruiterId).filter(u -> u.getRole() == Role.RECRUITER && u.isEmailVerified() && !u.isDisabled())
      .orElseThrow(() -> Access.error(404, "Recruteur indisponible."));
    Candidate shared = candidates.findByAccountIdAndOwnerId(account.getId(), recruiterId).orElse(null);
    if (shared == null && candidates.existsByOwnerIdAndEmailIgnoreCaseAndIdNot(recruiterId, account.getEmail(), -1L))
      throw Access.error(409, "Ce recruteur possède déjà un profil avec votre email. Contactez-le pour rapprocher les dossiers.");
    boolean added = shared == null;
    if (added) { shared = new Candidate(); shared.setOwnerId(recruiterId); shared.setAccountId(account.getId()); shared.setSource("PROFILE_SHARE"); }
    copyProfile(account, shared);
    shared = candidates.saveAndFlush(shared);
    copyResumes(self().getId(), shared);
    if (added) {
      events.notify(recruiter.getId(), account.getFullName() + " a partagé son profil avec vous.");
      events.activity(recruiterId, "Profil partagé par un candidat", account.getFullName());
      events.activity(account.getId(), "Profil partagé", recruiter.getFullName());
    }
    return shared;
  }

  private void copyProfile(User u, Candidate c) {
    c.setFullName(u.getFullName()); c.setEmail(u.getEmail()); c.setPhone(u.getPhone());
    c.setLocation(u.getLocation()); c.setJobTitle(u.getJobTitle());
  }

  private void copyResumes(Long sourceId, Candidate target) {
    Set<String> paths = new HashSet<>();
    resumes.findByCandidateId(target.getId()).forEach(r -> paths.add(r.getFilePath()));
    for (Resume cv : resumes.findByCandidateId(sourceId)) {
      if (paths.add(cv.getFilePath())) resumes.save(Resume.builder().candidate(target).fileName(cv.getFileName())
        .filePath(cv.getFilePath()).documentBytes(cv.getDocumentBytes()).extractedText(cv.getExtractedText()).build());
    }
  }

  @Transactional
  public void syncShares() {
    syncShares(access.user());
  }

  @Transactional
  public void syncShares(User u) {
    if (u.getRole() != Role.CANDIDATE) return;
    Candidate original = selfFor(u);
    for (Candidate shared : candidates.findByAccountId(u.getId())) {
      if (shared.getOwnerId() == null) continue;
      copyProfile(u, shared); candidates.save(shared); copyResumes(original.getId(), shared);
    }
  }

  @Transactional
  public void unshare(Long recruiterId) {
    Candidate c = candidates.findByAccountIdAndOwnerId(access.id(), recruiterId)
      .orElseThrow(() -> Access.error(404, "Profil partagé introuvable."));
    if (!apps.findByCandidateId(c.getId()).isEmpty()) throw Access.error(409,
      "Une candidature est en cours ou conservée dans l’historique. Contactez le recruteur pour retirer ce dossier.");
    if (!"PROFILE_SHARE".equals(c.getSource())) throw Access.error(409, "Ce dossier provient d’une candidature.");
    matches.deleteAll(matches.findAll().stream().filter(m -> Objects.equals(m.getCandidateId(),c.getId())).toList());
    resumes.deleteAll(resumes.findByCandidateId(c.getId())); candidates.delete(c);
    events.activity(access.id(), "Partage du profil retiré", "Recruteur #" + recruiterId);
  }

  public JobOffer published(Long id) {
    return offers
      .findById(id)
      .filter(o -> "OPEN".equals(o.getStatus()) && o.getOwnerId() != null)
      .orElseThrow(() ->
        Access.error(404, "Cette offre n'est plus ouverte aux candidatures.")
      );
  }

  @Transactional
  public JobApplication apply(Long offerId, String letter) {
    User u = access.user();
    JobOffer o = offers
      .findLockedById(offerId)
      .orElseThrow(() -> Access.error(404, "Offre introuvable."));
    if (
      !"OPEN".equals(o.getStatus()) || o.getOwnerId() == null
    ) throw Access.error(409, "Cette offre n'accepte plus de candidatures.");
    if (
      apps.existsByOfferIdAndAccountId(o.getId(), u.getId())
    ) throw Access.error(409, "Vous avez déjà postulé à cette offre.");
    Candidate source = self();
    Resume cv = resumeService.latest(source.getId());
    Candidate c = candidates
      .findByAccountIdAndOwnerId(u.getId(), o.getOwnerId())
      .orElseGet(Candidate::new);
    c.setAccountId(u.getId());
    c.setOwnerId(o.getOwnerId());
    c.setFullName(u.getFullName());
    c.setEmail(u.getEmail());
    c.setPhone(u.getPhone());
    c.setLocation(u.getLocation());
    c.setJobTitle(u.getJobTitle());
    c.setSource("DIRECT");
    c = candidates.saveAndFlush(c);
    if (
      resumes
        .findByCandidateId(c.getId())
        .stream()
        .noneMatch(r -> Objects.equals(r.getFilePath(), cv.getFilePath()))
    ) resumes.save(
      Resume.builder()
        .candidate(c)
        .fileName(cv.getFileName())
        .filePath(cv.getFilePath()).documentBytes(cv.getDocumentBytes())
        .extractedText(cv.getExtractedText())
        .build()
    );
    JobApplication a = new JobApplication();
    a.setOfferId(o.getId());
    a.setCandidateId(c.getId());
    a.setAccountId(u.getId());
    a.setOwnerId(o.getOwnerId());
    a.setCoverLetter(letter);
    a = apps.saveAndFlush(a);
    events.notify(
      o.getOwnerId(),
      "Nouvelle candidature de " + u.getFullName() + " pour " + o.getTitle()
    );
    events.notify(
      u.getId(),
      "Votre candidature à « " + o.getTitle() + " » est enregistrée."
    );
    events.activity(o.getOwnerId(), "Candidature reçue", o.getTitle());
    events.activity(u.getId(), "Candidature envoyée", o.getTitle());
    return a;
  }

  public Map<String, Object> view(JobApplication a, boolean recruiter) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", a.getId());
    m.put("offerId", a.getOfferId());
    m.put("candidateId", a.getCandidateId());
    m.put("status", a.getStatus());
    m.put("source", a.getSource());
    m.put("coverLetter", a.getCoverLetter());
    m.put("createdAt", a.getCreatedAt());
    m.put("updatedAt", a.getUpdatedAt());
    m.put(
      "offer",
      offers
        .findById(a.getOfferId())
        .map(JobOffer::getTitle)
        .orElse("Offre archivée")
    );
    if (recruiter) {
      Candidate c = access.candidate(a.getCandidateId());
      m.put("candidate", c.getFullName());
      m.put("email", c.getEmail());
    }
    return m;
  }

  @Transactional
  public JobApplication status(Long id, String status) {
    JobApplication a = apps
      .findById(id)
      .filter(x -> Objects.equals(x.getOwnerId(), access.id()))
      .orElseThrow(() -> Access.error(404, "Candidature introuvable."));
    a.setStatus(Fields.allowed(status, Fields.STATUSES));
    a.setUpdatedAt(LocalDateTime.now());
    apps.save(a);
    events.notify(
      a.getAccountId(),
      "Votre candidature à « " +
        access.offer(a.getOfferId()).getTitle() +
        " » : " +
        status
    );
    events.activity(
      access.id(),
      "Statut candidature : " + status,
      "Candidature #" + id
    );
    return a;
  }

  @Transactional
  public JobApplication associate(
    Long offerId,
    Long candidateId,
    String source
  ) {
    if ("DIRECT".equals(source)) throw Access.error(
      400,
      "Utilisez le portail candidat pour une candidature directe."
    );
    if (
      "CV_IMPORT".equals(source) &&
      resumes.findByCandidateId(candidateId).isEmpty()
    ) throw Access.error(400, "Importez un CV pour utiliser cette source.");
    JobOffer o = offers
      .findLockedById(offerId)
      .orElseThrow(() -> Access.error(404, "Offre introuvable."));
    access.offer(offerId);
    Candidate c = access.candidate(candidateId);
    if (!"OPEN".equals(o.getStatus())) throw Access.error(
      409,
      "Seules les offres ouvertes acceptent les candidatures."
    );
    if (
      apps.existsByOfferIdAndCandidateId(offerId, candidateId)
    ) throw Access.error(409, "Candidature déjà enregistrée.");
    JobApplication a = new JobApplication();
    a.setOfferId(offerId);
    a.setCandidateId(candidateId);
    a.setAccountId(c.getAccountId());
    a.setOwnerId(access.id());
    a.setSource(Fields.allowed(source, Fields.SOURCES));
    apps.saveAndFlush(a);
    events.notify(
      c.getAccountId(),
      "Une candidature vous concernant a été ajoutée pour " + o.getTitle()
    );
    events.activity(access.id(), "Candidature associée", o.getTitle());
    return a;
  }
}
