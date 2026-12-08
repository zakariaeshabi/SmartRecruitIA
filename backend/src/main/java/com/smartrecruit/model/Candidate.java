package com.smartrecruit.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Candidate {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long ownerId;
  private Long accountId;
  private String source;

  @Column(columnDefinition = "text")
  private String notes;

  private String fullName;
  private String email;
  private String phone;
  private String location;
  private String jobTitle;
  private Integer experienceYears;
  private String status;
  private java.time.LocalDateTime createdAt;

  @PrePersist
  void onCreate() {
    if (status == null) status = "NEW";
    if (createdAt == null) createdAt = java.time.LocalDateTime.now();
  }
}
