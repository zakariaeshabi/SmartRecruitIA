package com.smartrecruit.repository;

import com.smartrecruit.model.MatchRecord;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchRecordRepository
  extends JpaRepository<MatchRecord, Long>
{
  interface ApplicationScore {
    Long getApplicationId();
    Integer getScore();
  }

  @Query("""
    select a.id as applicationId, max(m.score) as score
    from JobApplication a, MatchRecord m
    where a.ownerId = :ownerId and m.offerId = a.offerId
      and m.candidateId = a.candidateId
    group by a.id
    """)
  List<ApplicationScore> scoresForOwner(@Param("ownerId") Long ownerId);

  List<MatchRecord> findByOfferIdOrderByScoreDesc(Long offerId);
  Optional<MatchRecord> findByOfferIdAndCandidateId(
    Long offerId,
    Long candidateId
  );
}
