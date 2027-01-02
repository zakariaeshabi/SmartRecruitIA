package com.smartrecruit.repository;

import com.smartrecruit.model.Resume;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ResumeRepository extends JpaRepository<Resume, Long> {
  interface ProfileText {
    String getExtractedText();
  }

  java.util.Optional<ProfileText> findFirstByCandidateIdOrderByIdDesc(Long candidateId);

  List<Resume> findByCandidateId(Long candidateId);
}
