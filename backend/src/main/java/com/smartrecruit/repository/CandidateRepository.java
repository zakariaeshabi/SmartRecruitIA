package com.smartrecruit.repository;

import com.smartrecruit.model.Candidate;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CandidateRepository extends JpaRepository<Candidate, Long> {
  List<Candidate> findByOwnerId(Long ownerId);
  List<Candidate> findByAccountId(Long accountId);
  Optional<Candidate> findByAccountIdAndOwnerIdIsNull(Long accountId);
  Optional<Candidate> findByAccountIdAndOwnerId(Long accountId, Long ownerId);
  boolean existsByOwnerIdAndEmailIgnoreCaseAndIdNot(
    Long ownerId,
    String email,
    Long id
  );
}
