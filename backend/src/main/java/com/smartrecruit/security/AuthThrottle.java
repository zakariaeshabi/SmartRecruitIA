package com.smartrecruit.security;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.web.filter.OncePerRequestFilter;

public class AuthThrottle extends OncePerRequestFilter {

  private static class Bucket {

    long window = System.currentTimeMillis();
    int count;

    synchronized boolean allow(long now) {
      if (now - window >= 60000) {
        window = now;
        count = 0;
      }
      return ++count <= 60;
    }
  }

  private final ConcurrentHashMap<String, Bucket> buckets =
    new ConcurrentHashMap<>();

  protected void doFilterInternal(
    HttpServletRequest request,
    HttpServletResponse response,
    FilterChain chain
  ) throws ServletException, IOException {
    if (
      (request.getRequestURI().startsWith("/api/auth/") ||
        request.getRequestURI().startsWith("/api/me/closure/")) &&
      !"OPTIONS".equals(request.getMethod())
    ) {
      long now = System.currentTimeMillis();
      if (buckets.size() > 4096) buckets
        .entrySet()
        .removeIf(e -> now - e.getValue().window >= 60000);
      if (buckets.size() > 4096) {
        response.setStatus(429);
        return;
      }
      if (
        !buckets
          .computeIfAbsent(request.getRemoteAddr() + (request.getRequestURI().startsWith("/api/me/") ? ":closure" : ":auth"), k -> new Bucket())
          .allow(now)
      ) {
        response.setStatus(429);
        response.setContentType("application/json;charset=UTF-8");
        response
          .getWriter()
          .write(
            "{\"error\":\"Trop de requêtes. Réessayez dans une minute.\"}"
          );
        return;
      }
    }
    chain.doFilter(request, response);
  }
}
