package com.smartrecruit.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class MatchService {

  private final Access access;
  private final ResumeService resumes;
  private final AiService ai;

  public String match(Long offerId, Long candidateId) {
    var offer = access.offer(offerId);
    access.candidate(candidateId);
    return ai.match(offer, resumes.latest(candidateId).getExtractedText());
  }
}
