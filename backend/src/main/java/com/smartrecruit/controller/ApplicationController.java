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

  @GetMapping
  public List<Map<String, Object>> all() {
    return apps
      .findByOwnerId(access.id())
      .stream()
      .map(a -> portal.view(a, true))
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
