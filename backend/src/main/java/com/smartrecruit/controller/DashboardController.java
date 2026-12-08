package com.smartrecruit.controller;

import com.smartrecruit.model.Candidate;
import com.smartrecruit.model.Interview;
import com.smartrecruit.model.JobOffer;
import com.smartrecruit.model.MatchRecord;
import com.smartrecruit.repository.*;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/stats/dashboard")
@RequiredArgsConstructor
public class DashboardController {

  private final JobOfferRepository offers;
  private final com.smartrecruit.service.Access access;
  private final JobApplicationRepository applications;
  private final CandidateRepository candidates;
  private final MatchRecordRepository matches;
  private final InterviewRepository interviews;
  private final ResumeRepository resumeRepository;

  private List<com.smartrecruit.model.Resume> resumesFor(Long id) {
    return resumeRepository.findByCandidateId(id);
  }

  private static Map<String, Object> pt(String name, Object value) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("name", name);
    m.put("value", value);
    return m;
  }

  private static YearMonth monthOf(Candidate c) {
    return c.getCreatedAt() == null ? null : YearMonth.from(c.getCreatedAt());
  }

  @GetMapping
  public Map<String, Object> dashboard(
    @RequestParam(defaultValue = "6") int months
  ) {
    int span = Math.max(1, Math.min(12, months));
    List<Candidate> cs = access.candidates();
    List<JobOffer> os = access.offers();
    Set<Long> offerIds = os
      .stream()
      .map(JobOffer::getId)
      .collect(Collectors.toSet());
    List<MatchRecord> ms = matches
      .findAll()
      .stream()
      .filter(m -> offerIds.contains(m.getOfferId()))
      .toList();
    List<Interview> is = interviews
      .findAll()
      .stream()
      .filter(
        i ->
          Objects.equals(i.getOwnerId(), access.id()) &&
          !"CANCELLED".equals(i.getStatus())
      )
      .toList();
    var apps = applications.findByOwnerId(access.id());
    LocalDateTime now = LocalDateTime.now();
    YearMonth cur = YearMonth.now();

    Map<Long, Candidate> candById = new HashMap<>();
    for (Candidate c : cs) candById.put(c.getId(), c);
    Map<Long, String> offerName = new HashMap<>();
    for (JobOffer o : os) offerName.put(o.getId(), o.getTitle());

    long thisMonth = cs
      .stream()
      .filter(c -> cur.equals(monthOf(c)))
      .count();
    long prevMonth = cs
      .stream()
      .filter(c -> cur.minusMonths(1).equals(monthOf(c)))
      .count();
    Object delta =
      prevMonth == 0
        ? null
        : Math.round(((thisMonth - prevMonth) * 100.0) / prevMonth);
    long avg = Math.round(
      ms.stream().mapToInt(MatchRecord::getScore).average().orElse(0)
    );
    long upcomingCount = is
      .stream()
      .filter(i -> i.getStartsAt() != null && i.getStartsAt().isAfter(now))
      .count();
    long openOffers = os
      .stream()
      .filter(o -> "OPEN".equalsIgnoreCase(o.getStatus()))
      .count();

    Map<String, Object> kpi = new LinkedHashMap<>();
    kpi.put("candidates", cs.size());
    kpi.put("candidatesDelta", delta);
    kpi.put("openOffers", openOffers);
    kpi.put("totalOffers", os.size());
    kpi.put("interviews", upcomingCount);
    kpi.put("avgScore", avg);
    kpi.put("analyses", ms.size());

    List<Map<String, Object>> trend = new ArrayList<>();
    for (int i = span - 1; i >= 0; i--) {
      YearMonth ym = cur.minusMonths(i);
      long cand = cs
        .stream()
        .filter(c -> ym.equals(monthOf(c)))
        .count();
      long ana = ms
        .stream()
        .filter(
          m ->
            m.getCreatedAt() != null &&
            YearMonth.from(m.getCreatedAt()).equals(ym)
        )
        .count();
      Map<String, Object> r = new LinkedHashMap<>();
      r.put(
        "month",
        ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.FRENCH)
      );
      r.put("candidates", cand);
      r.put("analyses", ana);
      trend.add(r);
    }

    Map<String, Long> status = new LinkedHashMap<>();
    for (Candidate c : cs)
      status.merge(
        c.getStatus() == null ? "NEW" : c.getStatus(),
        1L,
        Long::sum
      );
    List<Map<String, Object>> byStatus = new ArrayList<>();
    status.forEach((k, v) -> byStatus.add(pt(k, v)));

    List<Map<String, Object>> top = ms
      .stream()
      .sorted((a, b) -> Integer.compare(b.getScore(), a.getScore()))
      .limit(6)
      .map(m -> {
        Candidate c = candById.get(m.getCandidateId());
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("candidateId", m.getCandidateId());
        r.put(
          "candidate",
          c == null ? "#" + m.getCandidateId() : c.getFullName()
        );
        r.put("email", c == null ? "" : c.getEmail());
        r.put("phone", c == null || c.getPhone() == null ? "" : c.getPhone());
        r.put(
          "status",
          c == null || c.getStatus() == null ? "NEW" : c.getStatus()
        );
        r.put(
          "offer",
          offerName.getOrDefault(m.getOfferId(), "#" + m.getOfferId())
        );
        r.put("score", m.getScore());
        r.put("resultJson", m.getResultJson());
        return r;
      })
      .collect(Collectors.toList());

    List<Map<String, Object>> upcoming = is
      .stream()
      .filter(i -> i.getStartsAt() != null && i.getStartsAt().isAfter(now))
      .sorted(Comparator.comparing(Interview::getStartsAt))
      .limit(5)
      .map(i -> {
        Candidate c = candById.get(i.getCandidateId());
        Map<String, Object> r = new LinkedHashMap<>();
        r.put(
          "candidate",
          c == null ? "#" + i.getCandidateId() : c.getFullName()
        );
        r.put(
          "offer",
          offerName.getOrDefault(i.getOfferId(), "#" + i.getOfferId())
        );
        r.put("startsAt", i.getStartsAt().toString());
        r.put("status", i.getStatus());
        return r;
      })
      .collect(Collectors.toList());

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("kpi", kpi);
    out.put("trend", trend);
    out.put("byStatus", byStatus);
    out.put("top", top);
    out.put("upcoming", upcoming);
    out.put("applications", apps.size());
    var withCv = apps
      .stream()
      .filter(a -> !resumesFor(a.getCandidateId()).isEmpty())
      .toList();
    var analyzed = withCv
      .stream()
      .filter(a ->
        ms
          .stream()
          .anyMatch(
            m ->
              Objects.equals(m.getOfferId(), a.getOfferId()) &&
              Objects.equals(m.getCandidateId(), a.getCandidateId())
          )
      )
      .toList();
    out.put(
      "funnel",
      List.of(
        pt("Candidatures", apps.size()),
        pt("Avec CV", withCv.size()),
        pt("Avec analyse", analyzed.size()),
        pt(
          "Retenues après analyse",
          analyzed
            .stream()
            .filter(a -> "HIRED".equals(a.getStatus()))
            .count()
        )
      )
    );
    Map<String, Long> sources = apps
      .stream()
      .collect(
        Collectors.groupingBy(
          a -> Objects.toString(a.getSource(), "UNKNOWN"),
          Collectors.counting()
        )
      );
    out.put(
      "sources",
      sources
        .entrySet()
        .stream()
        .map(e -> pt(e.getKey(), e.getValue()))
        .toList()
    );
    out.put(
      "pipeline",
      com.smartrecruit.service.Fields.STATUSES.stream()
        .map(s ->
          pt(
            s,
            apps
              .stream()
              .filter(a -> s.equals(a.getStatus()))
              .count()
          )
        )
        .toList()
    );
    return out;
  }
}
