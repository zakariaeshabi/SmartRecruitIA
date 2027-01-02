package com.smartrecruit.security;

import com.smartrecruit.model.User;
import io.jsonwebtoken.*;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

  private static final int MAX_TOKEN_LENGTH = 4096;
  private final SecretKey key;
  private final JwtParser parser;
  private final long expiration;

  public JwtService(
    @Value("${app.jwt.secret}") String secret,
    @Value("${app.jwt.expiration-ms:28800000}") long expiration
  ) {
    this.expiration = expiration;
    key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
    // Only our uncompressed, signed sessions are supported (CVE-2026-142242).
    parser = Jwts.parser()
      .verifyWith(key)
      .zip().clear().and()
      .enc().clear().and()
      .key().clear().and()
      .build();
  }

  public String generateToken(User u) {
    return Jwts.builder()
      .subject(u.getEmail())
      .claim("uid", u.getId().toString())
      .claim("v", u.getTokenVersion())
      .issuedAt(new Date())
      .expiration(new Date(System.currentTimeMillis() + expiration))
      .signWith(key)
      .compact();
  }

  public Claims parse(String token) {
    if (token == null || token.length() > MAX_TOKEN_LENGTH) {
      throw new MalformedJwtException("Format de session invalide.");
    }
    int first = token.indexOf('.');
    int second = token.indexOf('.', first + 1);
    if (first < 1 || second <= first + 1 || second == token.length() - 1 ||
        token.indexOf('.', second + 1) >= 0) {
      throw new MalformedJwtException("Session signée attendue.");
    }
    return parser.parseSignedClaims(token).getPayload();
  }
}
