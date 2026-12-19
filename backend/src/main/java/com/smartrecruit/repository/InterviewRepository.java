package com.smartrecruit.repository;

import com.smartrecruit.model.Interview;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface InterviewRepository extends JpaRepository<Interview, Long> {
  List<Interview> findByOwnerIdOrderByStartsAtAsc(Long ownerId);
  List<Interview> findByApplicationIdInOrderByStartsAtAsc(java.util.Collection<Long> ids);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Interview> findLockedById(Long id);
}
