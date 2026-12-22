package com.smartrecruit.service;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.UserRepository;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class AccountClosure {
  private final Access access;
  private final UserRepository users;
  private final OtpService otp;
  private final PasswordEncoder encoder;
  private final JdbcTemplate db;

  private User current(String action) {
    User user = access.lockedUser();
    if (!(user.getRole() == Role.RECRUITER && "DELETE".equals(action)) &&
        !(user.getRole() == Role.CANDIDATE && "ARCHIVE".equals(action))) {
      throw Access.error(403, "Cette action ne correspond pas à votre compte.");
    }
    return user;
  }

  private String purpose(User u, String action) {
    return action + "_" + u.getId() + "_" + u.getTokenVersion();
  }

  @Transactional
  public void request(String action, String password) {
    User u = current(action);
    if (!encoder.matches(password, u.getPassword())) {
      throw Access.error(400, "Mot de passe actuel incorrect.");
    }
    otp.issue(u.getEmail(), purpose(u, action));
  }

  // Failed OTP attempts must be committed. Database failures roll back the entire operation.
  @Transactional(noRollbackFor = ResponseStatusException.class)
  public void confirm(String action, String code) {
    User u = current(action);
    otp.consume(u.getEmail(), purpose(u, action), code);
    users.flush();
    Long id = u.getId();
    db.update("DELETE FROM otp_challenges WHERE email = ? OR purpose = ?", u.getEmail(), "EMAIL_" + id);
    db.update("INSERT INTO closure_receipts(recipient, action) VALUES (?, ?)", u.getEmail(), action);
    if (u.getRole() == Role.CANDIDATE) {
      u.setDisabled(true);
      u.setArchivedAt(LocalDateTime.now());
      u.setPendingEmail(null);
      u.setTokenVersion(u.getTokenVersion() + 1);
      return;
    }

    // Do not turn historical copies into a second personal profile.
    db.update("UPDATE candidate SET owner_id = NULL, account_id = NULL WHERE owner_id = ?", id);
    db.update("UPDATE job_offer SET owner_id = NULL, status = 'ARCHIVED' WHERE owner_id = ?", id);
    db.update("""
      UPDATE job_applications SET owner_id = NULL,
        status = CASE WHEN status IN ('HIRED','REJECTED') THEN status ELSE 'ARCHIVED' END
      WHERE owner_id = ?
      """, id);
    db.update("""
      UPDATE interviews SET owner_id = NULL,
        status = CASE WHEN starts_at > ? THEN 'CANCELLED' ELSE status END
      WHERE owner_id = ?
      """, LocalDateTime.now(), id);
    db.update("DELETE FROM favorites WHERE user_id = ?", id);
    db.update("DELETE FROM notifications WHERE user_id = ?", id);
    db.update("DELETE FROM activity_events WHERE user_id = ?", id);
    users.delete(u);
    users.flush();
  }
}
