package com.smartrecruit.security;

import static org.junit.jupiter.api.Assertions.*;

import com.smartrecruit.model.User;
import io.jsonwebtoken.*;
import io.jsonwebtoken.io.Encoders;
import io.jsonwebtoken.io.CompressionAlgorithm;
import java.util.Date;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;

class JwtServiceTest {
  private final SecretKey key = Jwts.SIG.HS256.key().build();
  private final JwtService service = new JwtService(Encoders.BASE64.encode(key.getEncoded()), 60_000);

  @Test
  void signedSessionRetainsIdentityAndVersion() {
    var user = User.builder().id(12L).email("session@example.test").tokenVersion(3).build();
    var claims = service.parse(service.generateToken(user));
    assertEquals(user.getEmail(), claims.getSubject());
    assertEquals("12", claims.get("uid"));
    assertEquals(3L, assertInstanceOf(Number.class, claims.get("v")).longValue());
    assertNotNull(claims.getExpiration());
  }

  @Test
  void rejectsCompressionEvenWithAValidSignature() {
    for (var algorithm : new CompressionAlgorithm[] { Jwts.ZIP.DEF, Jwts.ZIP.GZIP }) {
      String token = Jwts.builder().subject("example").compressWith(algorithm).signWith(key).compact();
      assertThrows(JwtException.class, () -> service.parse(token));
    }
  }

  @Test
  void rejectsEncryptedAndInvalidCompactFormatsBeforeParsing() {
    for (String value : new String[] { null, "", "a.b.", "a..b", ".a.b", "a.b.c.d.e", "a.b." + "c".repeat(4093) }) {
      assertThrows(MalformedJwtException.class, () -> service.parse(value));
    }
  }

  @Test
  void rejectsExpiredAndForeignSessions() {
    String expired = Jwts.builder().subject("test").expiration(new Date(1)).signWith(key).compact();
    String other = Jwts.builder().subject("test").signWith(Jwts.SIG.HS256.key().build()).compact();
    assertThrows(ExpiredJwtException.class, () -> service.parse(expired));
    assertThrows(JwtException.class, () -> service.parse(other));
  }
}
