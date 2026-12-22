package com.smartrecruit.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.*;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private String fullName;

  @Column(unique = true, nullable = false)
  private String email;

  @JsonIgnore
  @Column(nullable = false)
  private String password;

  @Enumerated(EnumType.STRING)
  private Role role;

  private String firstName;
  private String lastName;
  private String phone;
  private String jobTitle;
  private String company;
  private String location;

  @Column(columnDefinition = "text")
  private String avatar;

  @Column(columnDefinition = "text")
  private String skills;

  @Column(columnDefinition = "text")
  private String education;

  @Column(columnDefinition = "text")
  private String experience;

  @Column(columnDefinition = "text")
  private String bio;

  @Builder.Default
  private String theme = "light";

  @Builder.Default
  private boolean notificationsEnabled = true;

  @Builder.Default
  private boolean compactView = false;

  @Builder.Default
  private boolean emailVerified = false;

  @JsonIgnore
  @Builder.Default
  private boolean disabled = false;

  @JsonIgnore
  @Builder.Default
  private int tokenVersion = 0;

  @JsonIgnore
  @Builder.Default
  private int failedLogins = 0;

  @JsonIgnore
  private LocalDateTime lockedUntil;

  @JsonIgnore
  private String pendingEmail;

  @JsonIgnore
  private LocalDateTime archivedAt;

  @JsonIgnore
  @Version
  private long rowVersion;
}
