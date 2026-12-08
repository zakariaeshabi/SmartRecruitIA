package com.smartrecruit.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.*;

@Entity
@Table(name = "notifications")
@Getter
@Setter
@NoArgsConstructor
public class Notice {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long userId;

  @Column(columnDefinition = "text")
  private String message;

  private boolean read;
  private LocalDateTime createdAt = LocalDateTime.now();
}
