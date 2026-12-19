package com.smartrecruit.controller;

import com.smartrecruit.dto.ResumeResponse;
import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.service.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/candidate")
@RequiredArgsConstructor
public class CandidatePortalController {

  private final Access access;
  private final PortalService portal;
  private final JobOfferRepository offers;
  private final JobApplicationRepository apps;
  private final FavoriteRepository favorites;
  private final ResumeService resumes;
  private final AiService ai;
  private final UserRepository users;
  private final CandidateRepository candidates;

  @GetMapping("/recruiters")
  public List<Map<String, Object>> recruiters() {
    Long accountId = access.id();
    Map<Long, Candidate> shared = new HashMap<>();
    for (Candidate c : candidates.findByAccountId(accountId)) {
      if (c.getOwnerId() != null) shared.put(c.getOwnerId(), c);
    }
    Set<Long> linked = new HashSet<>();
    apps.findByAccountId(accountId).forEach(a -> linked.add(a.getCandidateId()));
    return users.findAll().stream().filter(u -> u.getRole() == Role.RECRUITER && u.isEmailVerified() && !u.isDisabled()).map(u -> {
      Candidate profile = shared.get(u.getId());
      Map<String, Object> m = new LinkedHashMap<>();
      m.put("id", u.getId());
      m.put("name", u.getFullName());
      m.put("company", Objects.toString(u.getCompany(), ""));
      m.put("shared", profile != null);
      m.put("canUnshare", profile != null && "PROFILE_SHARE".equals(profile.getSource())
        && !linked.contains(profile.getId()));
      return m;
    }).toList();
  }

  @PostMapping("/recruiters/{id}/profile")
  public Map<String, String> share(@PathVariable Long id) {
    portal.share(id); return Map.of("message", "Votre profil et vos CV sont visibles par ce recruteur. Vous pouvez maintenant postuler à ses offres.");
  }

  @DeleteMapping("/recruiters/{id}/profile")
  public Map<String, String> unshare(@PathVariable Long id) {
    portal.unshare(id); return Map.of("message", "Le partage du profil a été retiré.");
  }

  @GetMapping("/offers")
  public List<JobOffer> offers() {
    return offers
      .findByStatus("OPEN")
      .stream()
      .filter(o -> o.getOwnerId() != null)
      .toList();
  }

  @GetMapping("/offers/{id}")
  public JobOffer offer(@PathVariable Long id) {
    return portal.published(id);
  }

  public record Apply(@Size(max = 10000) String coverLetter) {}

  @PostMapping("/offers/{id}/apply")
  public Map<String, Object> apply(
    @PathVariable Long id,
    @Valid @RequestBody Apply r
  ) {
    return portal.view(portal.apply(id, r.coverLetter()), false);
  }

  @GetMapping("/applications")
  public List<Map<String, Object>> applications() {
    return apps
      .findByAccountId(access.id())
      .stream()
      .sorted(Comparator.comparing(JobApplication::getId).reversed())
      .map(a -> portal.view(a, false))
      .toList();
  }

  @GetMapping("/favorites")
  public List<Long> favorites() {
    return favorites
      .findByUserId(access.id())
      .stream()
      .map(Favorite::getOfferId)
      .toList();
  }

  @PostMapping("/favorites/{id}")
  @Transactional
  public Map<String, Boolean> favorite(@PathVariable Long id) {
    portal.published(id);
    var existing = favorites.findByUserIdAndOfferId(access.id(), id);
    if (existing.isPresent()) {
      favorites.delete(existing.get());
      return Map.of("favorite", false);
    }
    Favorite f = new Favorite();
    f.setUserId(access.id());
    f.setOfferId(id);
    favorites.save(f);
    return Map.of("favorite", true);
  }

  @DeleteMapping("/favorites/{id}")
  public Map<String, Boolean> unfavorite(@PathVariable Long id) {
    favorites
      .findByUserIdAndOfferId(access.id(), id)
      .ifPresent(favorites::delete);
    return Map.of("favorite", false);
  }

  @GetMapping("/resumes")
  public List<ResumeResponse> resumes() {
    return resumes.list(portal.self().getId());
  }

  @PostMapping(value = "/resumes", consumes = "multipart/form-data")
  public ResumeResponse upload(@RequestParam("file") MultipartFile file) {
    ResumeResponse result = resumes.upload(portal.self().getId(), file);
    portal.syncShares();
    return result;
  }

  @PostMapping("/cv-analysis")
  public Map<String, String> analyze() {
    String cv = resumes.latest(portal.self().getId()).getExtractedText();
    return Map.of(
      "reply",
      ai.chat(
        "CV\n" + cv.substring(0, Math.min(cv.length(), 24000)),
        List.of(
          Map.of(
            "role",
            "user",
            "content",
            "Analyse la structure du CV, cite les compétences explicitement présentes et propose des améliorations concrètes sans inventer de formation, de compétence ou d'expérience. Sépare les faits et les suggestions."
          )
        )
      )
    );
  }

  public record Chat(
    @NotEmpty @Size(max = 20) List<Map<String, String>> messages
  ) {}

  @PostMapping("/chat")
  public Map<String, String> chat(@Valid @RequestBody Chat r) {
    String cv = resumes.latest(portal.self().getId()).getExtractedText();
    return Map.of(
      "reply",
      ai.chat(
        "CV\n" + cv.substring(0, Math.min(cv.length(), 24000)),
        r.messages()
      )
    );
  }

  @GetMapping("/recommendations")
  public List<Map<String, Object>> recommendations() {
    var list = resumes.list(portal.self().getId());
    if (list.isEmpty()) return List.of();
    String cv = resumes.latest(portal.self().getId()).getExtractedText();
    return offers()
      .stream()
      .map(o -> {
        Map<String, Object> m = new LinkedHashMap<>(ai.coverage(o, cv));
        m.put("offerId", o.getId());
        m.put("title", o.getTitle());
        return m;
      })
      .sorted(
        Comparator.<Map<String, Object>>comparingLong(m ->
          m.get("score") instanceof Number n ? n.longValue() : -1
        ).reversed()
      )
      .toList();
  }

  @PostMapping("/offers/{id}/match")
  public String match(@PathVariable Long id) {
    return ai.match(
      portal.published(id),
      resumes.latest(portal.self().getId()).getExtractedText()
    );
  }
}
