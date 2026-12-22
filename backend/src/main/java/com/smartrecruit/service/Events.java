package com.smartrecruit.service;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class Events {

  private final NoticeRepository notices;
  private final AuditEventRepository activities;
  private final UserRepository users;

  public void notify(Long userId, String text) {
    if (userId == null) return;
    users
      .findById(userId)
      .filter(u -> !u.isDisabled() && u.isNotificationsEnabled())
      .ifPresent(u -> {
        Notice n = new Notice();
        n.setUserId(userId);
        n.setMessage(text);
        notices.save(n);
      });
  }

  public void activity(Long userId, String action, String resource) {
    AuditEvent e = new AuditEvent();
    e.setUserId(userId);
    e.setAction(action);
    e.setResource(
      resource == null
        ? null
        : resource.substring(0, Math.min(resource.length(), 255))
    );
    activities.save(e);
  }
}
