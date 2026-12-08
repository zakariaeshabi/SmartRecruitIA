package com.smartrecruit.controller;

import com.smartrecruit.service.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/agent")
@RequiredArgsConstructor
public class AgentController {

  private final AgentService service;

  public record Chat(
    @NotNull Long offerId,
    @NotNull Long candidateId,
    @NotEmpty @Size(max = 20) List<Map<String, String>> messages
  ) {}

  @PostMapping("/chat")
  public Map<String, String> chat(@Valid @RequestBody Chat r) {
    return Map.of(
      "reply",
      service.chat(r.offerId(), r.candidateId(), r.messages())
    );
  }
}
