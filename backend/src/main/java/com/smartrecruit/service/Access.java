package com.smartrecruit.service;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class Access {

  private final UserRepository users;
  private final CandidateRepository candidates;
  private final JobOfferRepository offers;

  public User user() {
    var auth = SecurityContextHolder.getContext().getAuthentication();
    if (auth == null) throw error(401, "Session requise");
    return users
      .findByEmail(auth.getName())
      .filter(u -> !u.isDisabled())
      .orElseThrow(() -> error(401, "Session expirée"));
  }

  public User lockedUser() {
    var auth = SecurityContextHolder.getContext().getAuthentication();
    return users.findLockedByEmailIgnoreCase(auth.getName())
      .filter(u -> !u.isDisabled() && u.isEmailVerified())
      .orElseThrow(() -> error(401, "Session expirée."));
  }

  public Long id() {
    return user().getId();
  }

  public List<Candidate> candidates() {
    return candidates.findByOwnerId(id());
  }

  public List<JobOffer> offers() {
    return offers.findByOwnerId(id());
  }

  public Candidate candidate(Long id) {
    Candidate c = candidates
      .findById(id)
      .orElseThrow(() -> error(404, "Candidat introuvable"));
    if (!Objects.equals(c.getOwnerId(), id())) throw error(
      404,
      "Candidat introuvable"
    );
    return c;
  }

  public JobOffer offer(Long id) {
    JobOffer o = offers
      .findById(id)
      .orElseThrow(() -> error(404, "Offre introuvable"));
    if (!Objects.equals(o.getOwnerId(), id())) throw error(
      404,
      "Offre introuvable"
    );
    return o;
  }

  public static ResponseStatusException error(int code, String message) {
    return new ResponseStatusException(HttpStatus.valueOf(code), message);
  }
}
