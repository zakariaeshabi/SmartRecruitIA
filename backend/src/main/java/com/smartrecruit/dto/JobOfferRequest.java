package com.smartrecruit.dto;

import jakarta.validation.constraints.NotBlank;

public record JobOfferRequest(
  @NotBlank String title,
  String description,
  String requiredSkills,
  String location,
  String status
) {}
