package com.smartrecruit.controller;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.service.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/candidates")
@RequiredArgsConstructor
public class CandidateExtraController {

  private final com.smartrecruit.service.AiService ai;
  private final com.smartrecruit.service.ResumeService resumeService;
  private final CandidateService service;
  private final MatchRecordRepository matches;
  private final ResumeRepository resumes;
  private final Access access;

  private List<MatchRecord> records(Long id) {
    Set<Long> ids = new HashSet<>();
    access.offers().forEach(o -> ids.add(o.getId()));
    return matches
      .findAll()
      .stream()
      .filter(
        m ->
          Objects.equals(m.getCandidateId(), id) && ids.contains(m.getOfferId())
      )
      .toList();
  }

  private Map<String, Object> view(Candidate c) {
    var mine = records(c.getId());
    var best = mine
      .stream()
      .max(Comparator.comparingInt(MatchRecord::getScore))
      .orElse(null);
    var names = new HashMap<Long, String>();
    access.offers().forEach(o -> names.put(o.getId(), o.getTitle()));
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", c.getId());
    m.put("fullName", c.getFullName());
    m.put("email", c.getEmail());
    m.put("phone", c.getPhone());
    m.put("status", c.getStatus());
    m.put("location", c.getLocation());
    m.put("jobTitle", c.getJobTitle());
    m.put("experienceYears", c.getExperienceYears());
    m.put("createdAt", c.getCreatedAt());
    m.put("source", c.getSource());
    m.put("notes", c.getNotes());
    m.put("bestScore", best == null ? null : best.getScore());
    m.put("bestOfferId", best == null ? null : best.getOfferId());
    m.put("bestOffer", best == null ? null : names.get(best.getOfferId()));
    m.put("analyses", mine.size());
    m.put("resumes", resumes.findByCandidateId(c.getId()).size());
    return m;
  }

  @PostMapping("/{id}/extract")
  public Map<String, Object> extract(@PathVariable Long id) {
    access.candidate(id);
    return ai.extract(resumeService.latest(id).getExtractedText());
  }

  @GetMapping("/summary")
  public List<Map<String, Object>> summary() {
    return service.findAll().stream().map(this::view).toList();
  }

  @PostMapping("/full")
  public Map<String, Object> create(@RequestBody Map<String, Object> b) {
    return view(service.save(null, b));
  }

  @PutMapping("/{id}/details")
  public Map<String, Object> update(
    @PathVariable Long id,
    @RequestBody Map<String, Object> b
  ) {
    return view(service.save(id, b));
  }

  @GetMapping("/{id}/analyses")
  public List<Map<String, Object>> analyses(@PathVariable Long id) {
    access.candidate(id);
    return records(id)
      .stream()
      .map(m -> {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("offerId", m.getOfferId());
        v.put("offer", access.offer(m.getOfferId()).getTitle());
        v.put("score", m.getScore());
        v.put("resultJson", m.getResultJson());
        v.put("createdAt", m.getCreatedAt());
        return v;
      })
      .toList();
  }
}
