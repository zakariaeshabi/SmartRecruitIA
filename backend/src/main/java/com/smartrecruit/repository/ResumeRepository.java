package com.smartrecruit.repository;

import com.smartrecruit.model.Resume;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ResumeRepository extends JpaRepository<Resume, Long> {
  List<Resume> findByCandidateId(Long candidateId);
}
