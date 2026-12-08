package com.smartrecruit.repository;

import com.smartrecruit.model.JobApplication;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobApplicationRepository
  extends JpaRepository<JobApplication, Long>
{
  List<JobApplication> findByOwnerId(Long id);
  List<JobApplication> findByAccountId(Long id);
  List<JobApplication> findByCandidateId(Long id);
  boolean existsByOfferIdAndAccountId(Long offerId, Long accountId);
  boolean existsByOfferIdAndCandidateId(Long offerId, Long candidateId);
  Optional<JobApplication> findByOfferIdAndCandidateId(
    Long offerId,
    Long candidateId
  );
  long countByOfferId(Long id);
}
