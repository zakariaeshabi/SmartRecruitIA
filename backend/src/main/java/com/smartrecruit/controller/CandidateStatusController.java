package com.smartrecruit.controller;

import com.smartrecruit.model.Candidate;
import com.smartrecruit.service.CandidateService;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/candidates")
@RequiredArgsConstructor
public class CandidateStatusController {

  private final CandidateService service;

  @PutMapping("/{id}/status")
  public Candidate update(
    @PathVariable Long id,
    @RequestBody Map<String, String> b
  ) {
    return service.status(id, b.get("status"));
  }
}
