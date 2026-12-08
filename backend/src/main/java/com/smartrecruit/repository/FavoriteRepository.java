package com.smartrecruit.repository;

import com.smartrecruit.model.Favorite;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FavoriteRepository extends JpaRepository<Favorite, Long> {
  List<Favorite> findByUserId(Long id);
  Optional<Favorite> findByUserIdAndOfferId(Long userId, Long offerId);
}
