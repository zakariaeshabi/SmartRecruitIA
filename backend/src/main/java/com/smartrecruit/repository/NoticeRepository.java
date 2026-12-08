package com.smartrecruit.repository;

import com.smartrecruit.model.Notice;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NoticeRepository extends JpaRepository<Notice, Long> {
  List<Notice> findTop100ByUserIdOrderByCreatedAtDesc(Long userId);
}
