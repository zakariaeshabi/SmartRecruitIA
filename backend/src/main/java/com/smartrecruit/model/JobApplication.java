package com.smartrecruit.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.*;

@Entity
@Table(
  name = "job_applications",
  uniqueConstraints = {
    @UniqueConstraint(columnNames = { "offerId", "accountId" }),
    @UniqueConstraint(columnNames = { "offerId", "candidateId" }),
  }
)
@Getter
@Setter
@NoArgsConstructor
public class JobApplication {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long offerId;
  private Long candidateId;
  private Long accountId;
  private Long ownerId;
  private String status = "NEW";
  private String source = "DIRECT";

  @Column(columnDefinition = "text")
  private String coverLetter;

  private LocalDateTime createdAt = LocalDateTime.now();
  private LocalDateTime updatedAt = LocalDateTime.now();
}
