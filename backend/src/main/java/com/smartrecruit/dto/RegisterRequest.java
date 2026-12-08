package com.smartrecruit.dto;

import jakarta.validation.constraints.*;

public record RegisterRequest(
  @NotBlank @Size(max = 160) String fullName,
  @NotBlank @Email @Size(max = 254) String email,
  @NotBlank @Size(min = 10, max = 72) String password,
  @NotBlank @Pattern(regexp = "RECRUITER|CANDIDATE") String role
) {}
