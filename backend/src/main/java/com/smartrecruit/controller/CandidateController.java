package com.smartrecruit.controller;

import com.smartrecruit.dto.CandidateRequest;
import com.smartrecruit.dto.ResumeResponse;
import com.smartrecruit.model.Candidate;
import com.smartrecruit.service.CandidateService;
import com.smartrecruit.service.CandidateRemoval;
import jakarta.validation.constraints.*;
import com.smartrecruit.service.ResumeService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/candidates")
@RequiredArgsConstructor
public class CandidateController {

  private final CandidateService service;
  private final CandidateRemoval removal;
  private final ResumeService resumeService;

  @GetMapping
  public List<Candidate> all() {
    return service.findAll();
  }

  @GetMapping("/{id}")
  public Candidate one(@PathVariable Long id) {
    return service.findById(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public Candidate create(@Valid @RequestBody CandidateRequest r) {
    return service.create(r);
  }

  @PutMapping("/{id}")
  public Candidate update(
    @PathVariable Long id,
    @Valid @RequestBody CandidateRequest r
  ) {
    return service.update(id, r);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable Long id) {
    removal.remove(List.of(id), false);
  }

  public record Removal(@NotEmpty @Size(max = 500) List<@NotNull @Positive Long> ids,
                        @NotNull @AssertTrue Boolean confirmHistory) {}

  @PostMapping("/removal")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void remove(@Valid @RequestBody Removal request) {
    removal.remove(request.ids(), request.confirmHistory());
  }

  @PostMapping(
    value = "/{id}/resumes",
    consumes = MediaType.MULTIPART_FORM_DATA_VALUE
  )
  @ResponseStatus(HttpStatus.CREATED)
  public ResumeResponse upload(
    @PathVariable Long id,
    @RequestParam("file") MultipartFile file
  ) {
    return resumeService.upload(id, file);
  }

  @GetMapping("/{id}/resumes")
  public List<ResumeResponse> resumes(@PathVariable Long id) {
    return resumeService.list(id);
  }
}
