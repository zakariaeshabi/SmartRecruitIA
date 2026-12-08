package com.smartrecruit.repository;

import com.smartrecruit.model.AuditEvent;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuditEventRepository extends JpaRepository<AuditEvent, Long> {
  List<AuditEvent> findTop100ByUserIdOrderByCreatedAtDesc(Long userId);
}
