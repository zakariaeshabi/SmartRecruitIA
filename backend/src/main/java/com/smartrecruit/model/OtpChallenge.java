package com.smartrecruit.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.*;

@Entity
@Table(
  name = "otp_challenges",
  uniqueConstraints = @UniqueConstraint(columnNames = { "email", "purpose" })
)
@Getter
@Setter
@NoArgsConstructor
public class OtpChallenge {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private String email;
  private String purpose;
  private String codeHash;
  private LocalDateTime expiresAt;
  private LocalDateTime sentAt;
  private int attempts;
}
