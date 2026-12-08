package com.smartrecruit.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.*;

@Entity
@Table(name = "activity_events")
@Getter
@Setter
@NoArgsConstructor
public class AuditEvent {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long userId;
  private String action;
  private String resource;
  private LocalDateTime createdAt = LocalDateTime.now();
}
