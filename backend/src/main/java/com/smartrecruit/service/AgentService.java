package com.smartrecruit.service;

import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AgentService {

  private final Access access;
  private final ResumeService resumes;
  private final AiService ai;

  public String chat(
    Long offerId,
    Long candidateId,
    List<Map<String, String>> history
  ) {
    var offer = access.offer(offerId);
    access.candidate(candidateId);
    return ai.chat(
      ai.context(offer, resumes.latest(candidateId).getExtractedText()),
      history
    );
  }
}
