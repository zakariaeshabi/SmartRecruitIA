package com.smartrecruit.controller;

import com.smartrecruit.model.MatchRecord;
import com.smartrecruit.repository.MatchRecordRepository;
import com.smartrecruit.service.MatchService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/match")
@RequiredArgsConstructor
public class MatchController {

  private final MatchService service;
  private final com.smartrecruit.service.Access access;
  private final MatchRecordRepository records;

  private static final Pattern SCORE = Pattern.compile(
    "\"score\"\\s*:\\s*(\\d+)"
  );

  @PostMapping(
    value = "/{offerId}/{candidateId}",
    produces = MediaType.APPLICATION_JSON_VALUE
  )
  public String match(
    @PathVariable Long offerId,
    @PathVariable Long candidateId
  ) {
    String json = service.match(offerId, candidateId);
    Matcher m = SCORE.matcher(json);
    int score = m.find() ? Integer.parseInt(m.group(1)) : 0;
    MatchRecord r = records
      .findByOfferIdAndCandidateId(offerId, candidateId)
      .orElseGet(MatchRecord::new);
    r.setOfferId(offerId);
    r.setCandidateId(candidateId);
    r.setScore(score);
    r.setResultJson(json);
    r.setCreatedAt(LocalDateTime.now());
    records.save(r);
    return json;
  }

  @GetMapping("/offer/{offerId}")
  public List<MatchRecord> ranking(@PathVariable Long offerId) {
    access.offer(offerId);
    return records.findByOfferIdOrderByScoreDesc(offerId);
  }
}
