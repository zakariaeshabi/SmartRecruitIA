package com.smartrecruit.repository;

import com.smartrecruit.model.MatchRecord;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchRecordRepository
  extends JpaRepository<MatchRecord, Long>
{
  List<MatchRecord> findByOfferIdOrderByScoreDesc(Long offerId);
  Optional<MatchRecord> findByOfferIdAndCandidateId(
    Long offerId,
    Long candidateId
  );
}
