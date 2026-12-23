package com.smartrecruit.controller;

import com.smartrecruit.repository.*;
import com.smartrecruit.service.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/applications")
@RequiredArgsConstructor
public class ApplicationController {

  private final Access access;
  private final PortalService portal;
  private final JobApplicationRepository apps;

  private final MatchRecordRepository matches;

  @GetMapping
  public List<Map<String, Object>> all() {
    Long ownerId = access.id();
    Map<Long, Integer> scores = new HashMap<>();
    matches.scoresForOwner(ownerId).forEach(row ->
      scores.put(row.getApplicationId(), row.getScore())
    );
    return apps
      .findByOwnerId(ownerId)
      .stream()
      .map(a -> {
        var view = portal.view(a, true);
        if (scores.containsKey(a.getId())) view.put("score", scores.get(a.getId()));
        return view;
      })
      .toList();
  }

  @PostMapping
  public Map<String, Object> associate(@RequestBody Map<String, Object> b) {
    return portal.view(
      portal.associate(
        Fields.id(b, "offerId"),
        Fields.id(b, "candidateId"),
        Objects.toString(b.get("source"), "MANUAL")
      ),
      true
    );
  }

  @PutMapping("/{id}/status")
  public Map<String, Object> status(
    @PathVariable Long id,
    @RequestBody Map<String, String> b
  ) {
    return portal.view(portal.status(id, b.get("status")), true);
  }
}
