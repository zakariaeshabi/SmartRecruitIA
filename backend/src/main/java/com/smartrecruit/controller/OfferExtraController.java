package com.smartrecruit.controller;

import com.smartrecruit.model.JobOffer;
import com.smartrecruit.repository.JobApplicationRepository;
import com.smartrecruit.service.JobOfferService;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/offers")
@RequiredArgsConstructor
public class OfferExtraController {

  private final JobOfferService service;
  private final JobApplicationRepository apps;

  private Map<String, Object> view(JobOffer o) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", o.getId());
    m.put("title", o.getTitle());
    m.put("description", o.getDescription());
    m.put("requiredSkills", o.getRequiredSkills());
    m.put("location", o.getLocation());
    m.put("department", o.getDepartment());
    m.put("contractType", o.getContractType());
    m.put("workMode", o.getWorkMode());
    m.put("status", o.getStatus());
    m.put("createdAt", o.getCreatedAt());
    m.put("applications", apps.countByOfferId(o.getId()));
    return m;
  }

  @GetMapping("/summary")
  public List<Map<String, Object>> summary() {
    return service
      .findAll()
      .stream()
      .sorted(Comparator.comparing(JobOffer::getId).reversed())
      .map(this::view)
      .toList();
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

  @PostMapping("/{id}/duplicate")
  public Map<String, Object> duplicate(@PathVariable Long id) {
    return view(service.duplicate(id));
  }
}
