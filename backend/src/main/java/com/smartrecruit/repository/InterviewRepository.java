package com.smartrecruit.repository;

import com.smartrecruit.model.Interview;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterviewRepository extends JpaRepository<Interview, Long> {
  List<Interview> findAllByOrderByStartsAtAsc();
}
