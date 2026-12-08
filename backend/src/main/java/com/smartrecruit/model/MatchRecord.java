package com.smartrecruit.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "match_records")
@Getter
@Setter
@NoArgsConstructor
public class MatchRecord {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long offerId;
  private Long candidateId;
  private int score;

  @Column(columnDefinition = "text")
  private String resultJson;

  private LocalDateTime createdAt = LocalDateTime.now();
}
