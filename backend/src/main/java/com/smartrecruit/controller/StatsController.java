package com.smartrecruit.controller;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.service.Access;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/stats")
@RequiredArgsConstructor
public class StatsController {

  private final Access access;
  private final MatchRecordRepository matches;
  private final ResumeRepository resumes;
  private final InterviewRepository interviews;
  private final JobApplicationRepository apps;

  @GetMapping
  public Map<String, Object> stats() {
    var cs = access.candidates();
    var os = access.offers();
    Set<Long> ids = os
      .stream()
      .map(JobOffer::getId)
      .collect(Collectors.toSet());
    var ms = matches
      .findAll()
      .stream()
      .filter(m -> ids.contains(m.getOfferId()))
      .toList();
    var iv = interviews
      .findAll()
      .stream()
      .filter(i -> Objects.equals(i.getOwnerId(), access.id()))
      .toList();
    Map<String, Object> r = new LinkedHashMap<>();
    r.put("offers", os.size());
    r.put("candidates", cs.size());
    r.put("applications", apps.findByOwnerId(access.id()).size());
    r.put(
      "resumes",
      cs
        .stream()
        .mapToInt(c -> resumes.findByCandidateId(c.getId()).size())
        .sum()
    );
    r.put("analyses", ms.size());
    r.put(
      "averageScore",
      ms.isEmpty()
        ? null
        : Math.round(
            ms.stream().mapToInt(MatchRecord::getScore).average().orElse(0)
          )
    );
    r.put(
      "scoreHigh",
      ms
        .stream()
        .filter(m -> m.getScore() >= 70)
        .count()
    );
    r.put(
      "scoreMid",
      ms
        .stream()
        .filter(m -> m.getScore() >= 40 && m.getScore() < 70)
        .count()
    );
    r.put(
      "scoreLow",
      ms
        .stream()
        .filter(m -> m.getScore() < 40)
        .count()
    );
    r.put(
      "interviewsConfirmed",
      iv
        .stream()
        .filter(i -> "CONFIRMED".equals(i.getStatus()))
        .count()
    );
    r.put(
      "interviewsProposed",
      iv
        .stream()
        .filter(i -> "PROPOSED".equals(i.getStatus()))
        .count()
    );
    return r;
  }
}
