package com.smartrecruit.config;

import com.smartrecruit.security.JwtAuthFilter;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.*;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.*;
import org.springframework.security.web.authentication.*;
import org.springframework.web.cors.*;

@Configuration
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

  private final JwtAuthFilter jwt;

  @Bean
  SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
      .httpBasic(c -> c.disable())
      .formLogin(c -> c.disable())
      .logout(c -> c.disable())
      .csrf(c -> c.disable())
      .cors(Customizer.withDefaults())
      .sessionManagement(s ->
        s.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
      )
      .exceptionHandling(e ->
        e.authenticationEntryPoint(
          new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)
        )
      )
      .authorizeHttpRequests(a ->
        a
          // Kubernetes exposes this port only to the monitoring pods.
          .requestMatchers(r -> r.getLocalPort() == 9091 && "/actuator/prometheus".equals(r.getRequestURI()))
          .permitAll()
          .requestMatchers("/api/auth/**", "/api/health", "/error")
          .permitAll()
          .requestMatchers("/api/candidate/**")
          .hasRole("CANDIDATE")
          .requestMatchers(
            "/api/me",
            "/api/me/**",
            "/api/notifications/**",
            "/api/activity",
            "/api/resumes/**"
          )
          .authenticated()
          .requestMatchers("/api/admin/**")
          .hasRole("ADMIN")
          .requestMatchers("/api/**")
          .hasAnyRole("RECRUITER", "ADMIN")
          .anyRequest()
          .denyAll()
      )
      .addFilterBefore(jwt, UsernamePasswordAuthenticationFilter.class)
      .addFilterBefore(
        new com.smartrecruit.security.AuthThrottle(),
        com.smartrecruit.security.JwtAuthFilter.class
      );
    return http.build();
  }

  @Bean
  org.springframework.security.core.userdetails.UserDetailsService userDetails(
    com.smartrecruit.repository.UserRepository users
  ) {
    return email ->
      users
        .findByEmailIgnoreCase(email)
        .map(u ->
          org.springframework.security.core.userdetails.User.withUsername(
            u.getEmail()
          )
            .password(u.getPassword())
            .roles(u.getRole().name())
            .disabled(u.isDisabled() || !u.isEmailVerified())
            .build()
        )
        .orElseThrow(() ->
          new org.springframework.security.core.userdetails.UsernameNotFoundException(
            "Compte introuvable"
          )
        );
  }

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder(12);
  }

  @Bean
  CorsConfigurationSource corsConfigurationSource(
    @Value("${app.cors.allowed-origins}") String allowedOrigins
  ) {
    CorsConfiguration c = new CorsConfiguration();
    c.setAllowedOrigins(
      Arrays.stream(allowedOrigins.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList()
    );
    c.setAllowedMethods(
      List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
    );
    c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    c.setExposedHeaders(List.of("Content-Disposition"));
    UrlBasedCorsConfigurationSource s = new UrlBasedCorsConfigurationSource();
    s.registerCorsConfiguration("/**", c);
    return s;
  }
}
