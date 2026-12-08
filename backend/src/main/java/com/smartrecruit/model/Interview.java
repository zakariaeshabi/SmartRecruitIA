package com.smartrecruit.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "interviews")
@Getter
@Setter
@NoArgsConstructor
public class Interview {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long offerId;
  private Long ownerId;
  private Long applicationId;

  @Column(columnDefinition = "text")
  private String candidateReply;

  private Long candidateId;
  private LocalDateTime startsAt;
  private String status = "PROPOSED";

  @Column(columnDefinition = "text")
  private String notes;
}
