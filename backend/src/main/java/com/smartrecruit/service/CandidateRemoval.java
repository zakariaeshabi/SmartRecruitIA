package com.smartrecruit.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
@Slf4j
public class CandidateRemoval {
  private final Access access;
  private final Events events;
  private final NamedParameterJdbcTemplate db;

  @Value("${app.upload.dir}")
  private String uploadDir;

  // Only recruiter-side copies are removed. The candidate's private row has no owner.
  @Transactional
  public void remove(List<Long> ids, boolean includeHistory) {
    Long owner = access.id();
    var unique = new TreeSet<>(ids);
    var params = Map.of("ids", unique, "owner", owner);
    var locked = db.queryForList("""
      select id from candidate where owner_id=:owner and id in (:ids)
      order by id for update
      """, params, Long.class);
    if (locked.size() != unique.size()) throw Access.error(404, "Fiche introuvable.");
    if (!includeHistory && Boolean.TRUE.equals(db.queryForObject("""
        select exists(select 1 from job_applications where candidate_id in (:ids))
          or exists(select 1 from interviews where candidate_id in (:ids))
        """, params, Boolean.class))) {
      throw Access.error(409, "Confirmez la suppression de la fiche et de son historique.");
    }
    var paths = db.queryForList("""
      select distinct file_path from resume where candidate_id in (:ids)
      and file_path is not null
      """, params, String.class);
    db.update("delete from interviews where owner_id=:owner and candidate_id in (:ids)", params);
    db.update("delete from job_applications where owner_id=:owner and candidate_id in (:ids)", params);
    db.update("delete from match_records where candidate_id in (:ids)", params);
    db.update("delete from resume where candidate_id in (:ids)", params);
    db.update("delete from candidate where owner_id=:owner and id in (:ids)", params);
    events.activity(owner, "Suppression de fiches", String.valueOf(unique.size()));
    if (paths.isEmpty()) return;

    // A profile share can point to the same file as the original or another recruiter.
    Set<String> names = new HashSet<>();
    paths.forEach(path -> names.add(fileName(path)));
    db.queryForList("select distinct file_path from resume where file_path is not null",
      Map.of(), String.class).forEach(path -> names.remove(fileName(path)));
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() {
        for (String name : names) {
          if (!name.matches("[a-fA-F0-9-]{36}_[a-zA-Z0-9._-]+")) continue;
          try {
            Files.deleteIfExists(Path.of(uploadDir).resolve(name));
          } catch (IOException | SecurityException ex) {
            log.warn("Un fichier CV sans référence reste à nettoyer.");
          }
        }
      }
    });
  }

  private static String fileName(String path) {
    String normalized = path.replace('\\', '/');
    return normalized.substring(normalized.lastIndexOf('/') + 1);
  }
}
