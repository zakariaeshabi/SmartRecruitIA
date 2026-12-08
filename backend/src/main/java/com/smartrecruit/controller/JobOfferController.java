package com.smartrecruit.controller;

import com.smartrecruit.dto.JobOfferRequest;
import com.smartrecruit.model.JobOffer;
import com.smartrecruit.service.JobOfferService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/offers")
@RequiredArgsConstructor
public class JobOfferController {

  private final JobOfferService service;

  @GetMapping
  public List<JobOffer> all() {
    return service.findAll();
  }

  @GetMapping("/{id}")
  public JobOffer one(@PathVariable Long id) {
    return service.findById(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public JobOffer create(@Valid @RequestBody JobOfferRequest r) {
    return service.create(r);
  }

  @PutMapping("/{id}")
  public JobOffer update(
    @PathVariable Long id,
    @Valid @RequestBody JobOfferRequest r
  ) {
    return service.update(id, r);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable Long id) {
    service.delete(id);
  }
}
