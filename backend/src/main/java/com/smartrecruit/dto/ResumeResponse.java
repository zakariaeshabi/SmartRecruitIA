package com.smartrecruit.dto;

public record ResumeResponse(
  Long id,
  Long candidateId,
  String fileName,
  int textLength,
  String preview
) {}
