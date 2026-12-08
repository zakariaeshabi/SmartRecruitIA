package com.smartrecruit.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(
  name = "favorites",
  uniqueConstraints = @UniqueConstraint(columnNames = { "userId", "offerId" })
)
@Getter
@Setter
@NoArgsConstructor
public class Favorite {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long userId;
  private Long offerId;
}
