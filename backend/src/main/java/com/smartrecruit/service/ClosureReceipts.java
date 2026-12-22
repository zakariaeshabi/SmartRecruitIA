package com.smartrecruit.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@EnableScheduling
@RequiredArgsConstructor
@Slf4j
public class ClosureReceipts {
  private final JdbcTemplate db;
  private final OtpService mail;

  // A separate transaction sees only committed changes, even after a server restart.
  @Scheduled(fixedDelay = 3000, initialDelayString = "${app.receipts.initial:3000}")
  @Transactional
  public void deliver() {
    int expired = db.update("DELETE FROM closure_receipts WHERE created_at < now() - interval '24 hours'");
    if (expired > 0) log.warn("{} confirmation(s) de clôture non distribuée(s) après 24 h", expired);
    var pending = db.queryForList("""
      SELECT id, recipient, action FROM closure_receipts
      WHERE due_at <= now() ORDER BY due_at, id LIMIT 5 FOR UPDATE SKIP LOCKED
      """);
    for (var row : pending) {
      Object id = row.get("id");
      try {
        mail.receipt((String) row.get("recipient"), "DELETE".equals(row.get("action")));
        db.update("DELETE FROM closure_receipts WHERE id = ?", id);
      } catch (ResponseStatusException ex) {
        db.update("""
          UPDATE closure_receipts SET attempts = attempts + 1,
            due_at = now() + interval '1 minute' * LEAST(60, power(2, attempts)) WHERE id = ?
          """, id);
        log.warn("Confirmation de clôture {} en attente, nouvel essai programmé", id);
      }
    }
  }
}
