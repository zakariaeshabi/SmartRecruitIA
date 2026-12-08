package com.smartrecruit.repository;

import com.smartrecruit.model.JobOffer;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface JobOfferRepository extends JpaRepository<JobOffer, Long> {
  List<JobOffer> findByOwnerId(Long ownerId);
  List<JobOffer> findByStatus(String status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<JobOffer> findLockedById(Long id);
}
