package com.smartrecruit.controller;

import com.smartrecruit.service.InterviewPractice;
import com.smartrecruit.service.PortalService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/candidate/simulation")
@RequiredArgsConstructor
public class PracticeController {
  private final PortalService portal;
  private final InterviewPractice practice;

  public record Start(@NotNull @Positive Long offerId, Boolean useAi) {}
  public record Answer(
    @NotNull @Positive Long offerId,
    @Min(1) @Max(5) int step,
    @NotBlank @Size(max = 500) String question,
    @NotBlank @Size(max = 2000) String answer,
    Boolean useAi
  ) {}

  @PostMapping("/start")
  public InterviewPractice.Session start(@RequestBody @Valid Start data) {
    return practice.start(portal.published(data.offerId()), Boolean.TRUE.equals(data.useAi()));
  }

  @PostMapping("/review")
  public InterviewPractice.Review review(@RequestBody @Valid Answer data) {
    return practice.review(portal.published(data.offerId()), data.step(), data.question(),
      data.answer(), Boolean.TRUE.equals(data.useAi()));
  }
}
