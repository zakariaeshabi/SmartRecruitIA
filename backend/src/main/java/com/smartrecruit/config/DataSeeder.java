package com.smartrecruit.config;

import com.smartrecruit.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

  private final UserRepository users;
  private final PasswordEncoder encoder;

  public void run(String... args) {
    users
      .findByEmail("admin@smartrecruit.com")
      .filter(u -> encoder.matches("admin123", u.getPassword()))
      .ifPresent(u -> {
        u.setDisabled(true);
        u.setTokenVersion(u.getTokenVersion() + 1);
        users.save(u);
      });
  }
}
