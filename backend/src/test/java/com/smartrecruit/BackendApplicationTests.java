package com.smartrecruit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import com.smartrecruit.security.AuthThrottle;
import com.smartrecruit.security.JwtService;
import com.smartrecruit.service.*;
import java.net.*;
import java.net.http.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.Session;
import jakarta.mail.Multipart;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
  webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
  properties = {
    "app.jwt.secret=VGVzdE9ubHlOb3RQcm9kdWN0aW9uS2V5MzJCeXRlc01pbmltdW0=",
    "app.openai.api-key=",
    // The mocked JavaMailSender has no SMTP transport for the Actuator health probe.
    "management.health.mail.enabled=false",
    "app.receipts.initial=3600000",
    "app.mail.from=tests@smartrecruit.test",
    "app.upload.dir=target/test-uploads",
  }
)
@Testcontainers
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class BackendApplicationTests {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(
    "postgres:16"
  );

  @DynamicPropertySource
  static void db(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", postgres::getJdbcUrl);
    r.add("spring.datasource.username", postgres::getUsername);
    r.add("spring.datasource.password", postgres::getPassword);
  }

  @LocalServerPort
  int port;

  @Autowired
  UserRepository users;

  @Autowired
  JwtService jwt;

  @Autowired
  JobOfferRepository offers;

  @Autowired
  JobApplicationRepository apps;

  @Autowired
  OtpChallengeRepository otps;

  @Autowired
  AiService ai;

  @MockitoBean
  JavaMailSender mail;

  final JsonMapper json = JsonMapper.builder().build();
  final HttpClient client = HttpClient.newHttpClient();
  final Map<String, String> codes = new ConcurrentHashMap<>();
  static String recruiter, other, candidate;
  static long offerId, candidateId, applicationId, resumeId, interviewId;

  @BeforeEach
  void capture() {
    when(mail.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
    doAnswer(inv -> {
      MimeMessage m = inv.getArgument(0);
      var rendered = new java.io.ByteArrayOutputStream();
      m.writeTo(rendered);
      String mime = rendered.toString(java.nio.charset.StandardCharsets.ISO_8859_1);
      assertTrue(mime.contains("Content-ID: <smartrecruit-logo>"));
      assertTrue(mime.contains("Content-Type: image/png"));
      assertTrue(mailText(m.getContent()).contains("cid:smartrecruit-logo"));
      if (m.getSubject().contains("a été")) {
        String content = mailText(m.getContent());
        assertTrue(content.contains("<html") && !content.contains("{{") && !content.contains("VOTRE CODE DE CONFIRMATION"));
        delivered.put(((jakarta.mail.internet.InternetAddress)m.getAllRecipients()[0]).getAddress(),content);
        return null;
      }
      Matcher match = Pattern.compile("[0-9]{6}").matcher(
        mailText(m.getContent())
      );
      assertTrue(match.find());
      codes.put(((jakarta.mail.internet.InternetAddress)m.getAllRecipients()[0]).getAddress(), match.group());
      return null;
    })
      .when(mail)
      .send(any(MimeMessage.class));
  }

  private String mailText(Object content) throws Exception {
    if (content instanceof Multipart parts) { StringBuilder result = new StringBuilder();
      for (int i=0;i<parts.getCount();i++) result.append(mailText(parts.getBodyPart(i).getContent())); return result.toString(); }
    return Objects.toString(content, "");
  }

  record Reply(int status, String text) {
    Map<String, Object> map() {
      return JsonMapper.builder().build().readValue(
        text, new tools.jackson.core.type.TypeReference<Map<String, Object>>() {}
      );
    }

    long id() {
      return ((Number) map().get("id")).longValue();
    }
  }

  Reply req(
    String method,
    String url,
    String token,
    Object body
  ) throws Exception {
    var b = HttpRequest.newBuilder(
      URI.create("http://127.0.0.1:" + port + url)
    ).timeout(Duration.ofSeconds(20));
    if (token != null) b.header("Authorization", "Bearer " + token);
    if (body != null) b.header("Content-Type", "application/json");
    b.method(
      method,
      body == null
        ? HttpRequest.BodyPublishers.noBody()
        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))
    );
    var r = client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    return new Reply(r.statusCode(), r.body());
  }

  String account(String email, String role) throws Exception {
    Reply r = req(
      "POST",
      "/api/auth/register",
      null,
      Map.of(
        "fullName",
        "Test " + role,
        "email",
        email,
        "password",
        "SecureTestPass123!",
        "role",
        role
      )
    );
    assertEquals(200, r.status, r.text);
    String code = codes.get(email);
    assertNotNull(code);
    assertFalse(
      otps
        .findAll()
        .stream()
        .anyMatch(o -> code.equals(o.getCodeHash()))
    );
    Reply verified = req(
      "POST",
      "/api/auth/verify",
      null,
      Map.of("email", email, "code", code)
    );
    assertEquals(200, verified.status, verified.text);
    assertEquals(
      400,
      req(
        "POST",
        "/api/auth/verify",
        null,
        Map.of("email", email, "code", code)
      ).status
    );
    return (String) verified.map().get("token");
  }

  @Test
  @Order(0)
  void publicHealthIdentifiesTheApplicationAndDatabase() throws Exception {
    Reply health = req("GET", "/api/health", null, null);
    assertEquals(200, health.status, health.text);
    assertEquals("UP", health.map().get("status"));
    assertEquals("smartrecruit-api", health.map().get("service"));
    for (var origin : Map.of("http://127.0.0.1:5173", 200, "https://untrusted.invalid", 403).entrySet()) {
      var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/health"))
        .header("Origin", origin.getKey()).GET().build();
      assertEquals(origin.getValue(), client.send(request, HttpResponse.BodyHandlers.ofString()).statusCode());
    }
  }

  @Test
  @Order(1)
  void registrationAndRoles() throws Exception {
    recruiter = account("recruiter@smartrecruit.test", "RECRUITER");
    other = account("other@smartrecruit.test", "RECRUITER");
    candidate = account("candidate@smartrecruit.test", "CANDIDATE");
    assertEquals(
      400,
      req(
        "POST",
        "/api/auth/register",
        null,
        Map.of(
          "fullName",
          "Hacker",
          "email",
          "admin2@test.tld",
          "password",
          "SecureTestPass123!",
          "role",
          "ADMIN"
        )
      ).status
    );
    assertEquals(401, req("GET", "/api/offers", null, null).status);
    assertEquals(403, req("GET", "/api/offers", candidate, null).status);
    assertEquals(
      403,
      req("GET", "/api/candidate/offers", recruiter, null).status
    );
    assertFalse(
      req("GET", "/api/me", candidate, null).text.contains("password")
    );
    assertEquals(
      "CANDIDATE",
      req("GET", "/api/me", candidate, null).map().get("role")
    );
    assertEquals(
      409,
      req(
        "POST",
        "/api/auth/register",
        null,
        Map.of(
          "fullName",
          "Duplicate",
          "email",
          "CANDIDATE@SMARTRECRUIT.TEST",
          "password",
          "SecureTestPass123!",
          "role",
          "CANDIDATE"
        )
      ).status
    );
  }

  @Test
  @Order(2)
  void profileAndPreferencesSurviveLogin() throws Exception {
    assertEquals(
      200,
      req(
        "PUT",
        "/api/me",
        candidate,
        Map.of(
          "fullName",
          "Candidat modifié",
          "firstName",
          "Alice",
          "lastName",
          "Test",
          "phone",
          "+212600000000",
          "jobTitle",
          "Développeuse Java",
          "skills",
          "Java, SQL",
          "education",
          "École test",
          "experience",
          "Stage Java"
        )
      ).status
    );
    assertEquals(
      200,
      req(
        "PUT",
        "/api/me/preferences",
        candidate,
        Map.of(
          "theme",
          "dark",
          "notificationsEnabled",
          true,
          "compactView",
          true
        )
      ).status
    );
    Reply login = req(
      "POST",
      "/api/auth/login",
      null,
      Map.of(
        "email",
        "candidate@smartrecruit.test",
        "password",
        "SecureTestPass123!"
      )
    );
    candidate = (String) login.map().get("token");
    var me = req("GET", "/api/me", candidate, null).map();
    assertEquals(me, login.map().get("user"));
    for (String internal : List.of("password", "tokenVersion", "failedLogins",
          "lockedUntil", "pendingEmail", "rowVersion", "archivedAt", "disabled")) {
      assertFalse(me.containsKey(internal), internal);
    }
    assertEquals("Alice", me.get("firstName"));
    assertEquals("dark", me.get("theme"));
    assertEquals(false, me.get("compactView"));
    assertEquals("+212600000000", me.get("phone"));
    assertEquals(
      400,
      req(
        "PUT",
        "/api/me/preferences",
        candidate,
        Map.of(
          "theme",
          "fake",
          "notificationsEnabled",
          true,
          "compactView",
          false
        )
      ).status
    );
    assertEquals(
      400,
      req(
        "PUT",
        "/api/me",
        candidate,
        Map.of("fullName", "Alice", "avatar", "data:image/svg+xml;base64,AAAA")
      ).status
    );
  }

  @Test
  @Order(3)
  void offerLifecycleAndIsolation() throws Exception {
    Reply r = req(
      "POST",
      "/api/offers/full",
      recruiter,
      Map.of(
        "title",
        "Développeur Java",
        "description",
        "Développement de services Java et PostgreSQL.",
        "requiredSkills",
        "Java, PostgreSQL",
        "location",
        "Casablanca",
        "contractType",
        "CDI",
        "status",
        "DRAFT"
      )
    );
    assertEquals(200, r.status, r.text);
    offerId = r.id();
    assertEquals(
      "[]",
      req("GET", "/api/candidate/offers", candidate, null).text
    );
    assertEquals(
      404,
      req(
        "PUT",
        "/api/offers/" + offerId + "/details",
        other,
        Map.of("title", "Vol")
      ).status
    );
    assertEquals(404, req("GET", "/api/offers/" + offerId, other, null).status);
    assertEquals("[]", req("GET", "/api/offers/summary", other, null).text);
    assertEquals(
      200,
      req(
        "PUT",
        "/api/offers/" + offerId + "/details",
        recruiter,
        Map.of("status", "OPEN")
      ).status
    );
    assertTrue(
      req("GET", "/api/candidate/offers", candidate, null).text.contains(
        "Développeur Java"
      )
    );
    assertEquals(
      200,
      req(
        "POST",
        "/api/candidate/favorites/" + offerId,
        candidate,
        Map.of()
      ).status
    );
    assertTrue(
      req("GET", "/api/candidate/favorites", candidate, null).text.contains(
        "" + offerId
      )
    );
  }

  @Test
  @Order(4)
  void cvImportApplicationAndPermissions() throws Exception {
    assertEquals(
      400,
      req(
        "POST",
        "/api/candidate/offers/" + offerId + "/apply",
        candidate,
        Map.of()
      ).status
    );
    byte[] pdf;
    try (var doc = new org.apache.pdfbox.pdmodel.PDDocument()) {
      var page = new org.apache.pdfbox.pdmodel.PDPage();
      doc.addPage(page);
      try (
        var content = new org.apache.pdfbox.pdmodel.PDPageContentStream(
          doc,
          page
        )
      ) {
        content.beginText();
        content.setFont(
          new org.apache.pdfbox.pdmodel.font.PDType1Font(
            org.apache.pdfbox.pdmodel.font.Standard14Fonts.FontName.HELVETICA
          ),
          12
        );
        content.newLineAtOffset(50, 700);
        content.showText(
          "Alice Test - Java, PostgreSQL - developer internship"
        );
        content.endText();
      }
      var out = new java.io.ByteArrayOutputStream();
      doc.save(out);
      pdf = out.toByteArray();
    }
    String boundary = "SmartRecruitTestBoundary";
    var out = new java.io.ByteArrayOutputStream();
    out.write(
      (
        "--" +
        boundary +
        "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"cv.pdf\"\r\nContent-Type: application/pdf\r\n\r\n"
      ).getBytes()
    );
    out.write(pdf);
    out.write(("\r\n--" + boundary + "--\r\n").getBytes());
    var request = HttpRequest.newBuilder(
      URI.create("http://127.0.0.1:" + port + "/api/candidate/resumes")
    )
      .header("Authorization", "Bearer " + candidate)
      .header("Content-Type", "multipart/form-data; boundary=" + boundary)
      .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray()))
      .build();
    var uploaded = client.send(request, HttpResponse.BodyHandlers.ofString());
    assertEquals(200, uploaded.statusCode(), uploaded.body());
    resumeId = (
      (Number) json.readValue(uploaded.body(), Map.class).get("id")
    ).longValue();
    assertTrue(uploaded.body().contains("Java"));
    assertEquals(
      200,
      req(
        "GET",
        "/api/resumes/" + resumeId + "/download",
        candidate,
        null
      ).status
    );
    assertEquals(
      404,
      req("GET", "/api/resumes/" + resumeId + "/download", other, null).status
    );
    Reply applied = req(
      "POST",
      "/api/candidate/offers/" + offerId + "/apply",
      candidate,
      Map.of("coverLetter", "Je souhaite rejoindre votre équipe.")
    );
    assertEquals(200, applied.status, applied.text);
    applicationId = applied.id();
    candidateId = ((Number) applied.map().get("candidateId")).longValue();
    assertEquals(
      409,
      req(
        "POST",
        "/api/candidate/offers/" + offerId + "/apply",
        candidate,
        Map.of()
      ).status
    );
    assertTrue(
      req("GET", "/api/applications", recruiter, null).text.contains(
        "Candidat modifié"
      )
    );
    assertEquals("[]", req("GET", "/api/applications", other, null).text);
    assertEquals(
      404,
      req("GET", "/api/candidates/" + candidateId, other, null).status
    );
    assertEquals(
      404,
      req(
        "PUT",
        "/api/candidates/" + candidateId + "/details",
        other,
        Map.of("fullName", "Interdit")
      ).status
    );
  }

  @Test
  @Order(5)
  void candidatesPipelineAndRealStatistics() throws Exception {
    assertEquals(
      200,
      req(
        "PUT",
        "/api/candidates/" + candidateId + "/details",
        recruiter,
        Map.of(
          "phone",
          "+212611111111",
          "notes",
          "Note privée du recruteur",
          "experienceYears",
          2
        )
      ).status
    );
    assertEquals(
      400,
      req(
        "PUT",
        "/api/candidates/" + candidateId + "/details",
        recruiter,
        Map.of("email", "invalide")
      ).status
    );
    assertEquals(
      200,
      req(
        "PUT",
        "/api/applications/" + applicationId + "/status",
        recruiter,
        Map.of("status", "SHORTLISTED")
      ).status
    );
    assertTrue(
      req("GET", "/api/candidate/applications", candidate, null).text.contains(
        "SHORTLISTED"
      )
    );
    assertFalse(
      req("GET", "/api/candidate/applications", candidate, null).text.contains(
        "Note privée"
      )
    );
    assertEquals(
      404,
      req(
        "PUT",
        "/api/applications/" + applicationId + "/status",
        other,
        Map.of("status", "HIRED")
      ).status
    );
    var dashboard = req("GET", "/api/stats/dashboard", recruiter, null);
    assertEquals(200, dashboard.status, dashboard.text);
    assertEquals(1, ((Number) dashboard.map().get("applications")).intValue());
    assertTrue(dashboard.text.contains("DIRECT"));
    assertFalse(dashboard.text.contains("LinkedIn"));
    assertEquals(
      409,
      req("DELETE", "/api/offers/" + offerId, recruiter, null).status
    );
    assertEquals(
      409,
      req("DELETE", "/api/candidates/" + candidateId, recruiter, null).status
    );
  }

  @Test
  @Order(6)
  void interviewRoundTripAndNotifications() throws Exception {
    String date = LocalDateTime.now()
      .plusDays(2)
      .withSecond(0)
      .withNano(0)
      .toString();
    Reply proposed = req(
      "POST",
      "/api/interviews",
      recruiter,
      Map.of(
        "offerId",
        offerId,
        "candidateId",
        candidateId,
        "startsAt",
        date,
        "notes",
        "Note interne"
      )
    );
    assertEquals(200, proposed.status, proposed.text);
    interviewId = proposed.id();
    assertTrue(
      req("GET", "/api/candidate/interviews", candidate, null).text.contains(
        "PROPOSED"
      )
    );
    assertFalse(
      req("GET", "/api/candidate/interviews", candidate, null).text.contains(
        "Note interne"
      )
    );
    assertEquals(
      404,
      req("DELETE", "/api/interviews/" + interviewId, other, null).status
    );
    assertEquals(
      409,
      req(
        "POST",
        "/api/interviews/" + interviewId + "/confirm",
        recruiter,
        Map.of()
      ).status
    );
    assertEquals(
      200,
      req(
        "POST",
        "/api/candidate/interviews/" + interviewId + "/respond",
        candidate,
        Map.of("status", "CONFIRMED")
      ).status
    );
    assertTrue(
      req("GET", "/api/interviews", recruiter, null).text.contains("CONFIRMED")
    );
    assertTrue(
      req("GET", "/api/notifications", recruiter, null).text.contains(
        "entretien confirmé"
      )
    );
    assertEquals(
      200,
      req(
        "POST",
        "/api/candidate/interviews/" + interviewId + "/respond",
        candidate,
        Map.of(
          "status",
          "RESCHEDULE_REQUESTED",
          "message",
          "Disponible le lendemain matin."
        )
      ).status
    );
    assertTrue(
      req("GET", "/api/interviews", recruiter, null).text.contains(
        "Disponible le lendemain"
      )
    );
    assertEquals(
      200,
      req(
        "PUT",
        "/api/interviews/" + interviewId,
        recruiter,
        Map.of("startsAt", LocalDateTime.now().plusDays(3).toString())
      ).status
    );
    assertEquals(
      409,
      req(
        "POST",
        "/api/interviews",
        recruiter,
        Map.of(
          "offerId",
          offerId,
          "candidateId",
          candidateId,
          "startsAt",
          LocalDateTime.now().plusDays(3).plusMinutes(5).toString()
        )
      ).status
    );
    assertEquals(
      200,
      req("DELETE", "/api/interviews/" + interviewId, recruiter, null).status
    );
    assertEquals(
      409,
      req(
        "POST",
        "/api/candidate/interviews/" + interviewId + "/respond",
        candidate,
        Map.of("status", "CONFIRMED")
      ).status
    );
  }

  @Test
  @Order(7)
  void closedOffersAndAiFailure() throws Exception {
    assertEquals(
      200,
      req(
        "PUT",
        "/api/offers/" + offerId + "/details",
        recruiter,
        Map.of("status", "CLOSED")
      ).status
    );
    assertEquals(
      "[]",
      req("GET", "/api/candidate/offers", candidate, null).text
    );
    assertEquals(
      404,
      req("GET", "/api/candidate/offers/" + offerId, candidate, null).status
    );
    assertEquals(
      503,
      req(
        "POST",
        "/api/match/" + offerId + "/" + candidateId,
        recruiter,
        Map.of()
      ).status
    );
    assertEquals(
      404,
      req(
        "POST",
        "/api/match/" + offerId + "/" + candidateId,
        other,
        Map.of()
      ).status
    );
    JobOffer o = offers.findById(offerId).orElseThrow();
    var coverage = ai.coverage(o, "JavaScript experience, no database listed.");
    assertEquals(0L, coverage.get("score"));
    assertEquals(
      100L,
      ai.coverage(o, "Java and PostgreSQL are mentioned.").get("score")
    );
    assertEquals(
      200,
      req(
        "PUT",
        "/api/offers/" + offerId + "/details",
        recruiter,
        Map.of("status", "OPEN")
      ).status
    );
  }

  @Test
  @Order(8)
  void otpAndPasswordSecurity() throws Exception {
    Reply sent = req(
      "POST",
      "/api/auth/forgot",
      null,
      Map.of("email", "candidate@smartrecruit.test")
    );
    assertEquals(200, sent.status);
    String code = codes.get("candidate@smartrecruit.test");
    assertEquals(
      429,
      req(
        "POST",
        "/api/auth/forgot",
        null,
        Map.of("email", "candidate@smartrecruit.test")
      ).status
    );
    assertEquals(
      400,
      req(
        "POST",
        "/api/auth/reset",
        null,
        Map.of(
          "email",
          "candidate@smartrecruit.test",
          "code",
          "notcode",
          "password",
          "NewSecurePass123!"
        )
      ).status
    );
    assertEquals(
      200,
      req(
        "POST",
        "/api/auth/reset",
        null,
        Map.of(
          "email",
          "candidate@smartrecruit.test",
          "code",
          code,
          "password",
          "NewSecurePass123!"
        )
      ).status
    );
    assertEquals(401, req("GET", "/api/me", candidate, null).status);
    assertEquals(
      401,
      req(
        "POST",
        "/api/auth/login",
        null,
        Map.of(
          "email",
          "candidate@smartrecruit.test",
          "password",
          "SecureTestPass123!"
        )
      ).status
    );
    candidate = (String) req(
      "POST",
      "/api/auth/login",
      null,
      Map.of(
        "email",
        "candidate@smartrecruit.test",
        "password",
        "NewSecurePass123!"
      )
    )
      .map()
      .get("token");
    assertEquals(
      "dark",
      req("GET", "/api/me", candidate, null).map().get("theme")
    );
    assertTrue(
      users
        .findByEmail("candidate@smartrecruit.test")
        .orElseThrow()
        .getPassword()
        .startsWith("$2")
    );
    assertEquals(
      200,
      req("POST", "/api/me/logout", candidate, Map.of()).status
    );
    assertEquals(401, req("GET", "/api/me", candidate, null).status);
  }

  @Test
  @Order(9)
  void otpAttemptsAndExpiry() throws Exception {
    String email = "blocked@smartrecruit.test";
    assertEquals(
      200,
      req(
        "POST",
        "/api/auth/register",
        null,
        Map.of(
          "fullName",
          "Test",
          "email",
          email,
          "password",
          "SecureTestPass123!",
          "role",
          "CANDIDATE"
        )
      ).status
    );
    for (int n = 0; n < 5; n++) assertEquals(
      400,
      req(
        "POST",
        "/api/auth/verify",
        null,
        Map.of("email", email, "code", "invalid")
      ).status
    );
    assertEquals(
      429,
      req(
        "POST",
        "/api/auth/verify",
        null,
        Map.of("email", email, "code", codes.get(email))
      ).status
    );
    var otp = otps
      .findAll()
      .stream()
      .filter(x -> email.equals(x.getEmail()))
      .findFirst()
      .orElseThrow();
    otp.setAttempts(0);
    otp.setExpiresAt(LocalDateTime.now().minusMinutes(1));
    otps.save(otp);
    assertEquals(
      400,
      req(
        "POST",
        "/api/auth/verify",
        null,
        Map.of("email", email, "code", codes.get(email))
      ).status
    );
  }

  @Test
  @Order(10)
  void smtpFailureDoesNotCreateSuccessfulAccount() throws Exception {
    doThrow(new org.springframework.mail.MailSendException("SMTP unavailable"))
      .when(mail)
      .send(any(MimeMessage.class));
    Reply r = req(
      "POST",
      "/api/auth/register",
      null,
      Map.of(
        "fullName",
        "SMTP failure",
        "email",
        "smtp-fail@test.tld",
        "password",
        "SecureTestPass123!",
        "role",
        "CANDIDATE"
      )
    );
    assertEquals(503, r.status, r.text);
    assertFalse(users.existsByEmail("smtp-fail@test.tld"));
  }

  @Test
  @Order(11)
  void legacyMigrationPreservesData() throws Exception {
    for (int recruiters : List.of(1, 2)) {
      String schema = "legacy_test_" + recruiters;
      try (
        var conn = java.sql.DriverManager.getConnection(
          postgres.getJdbcUrl(),
          postgres.getUsername(),
          postgres.getPassword()
        );
        var sql = conn.createStatement()
      ) {
        sql.execute("CREATE SCHEMA " + schema);
        sql.execute("SET search_path TO " + schema);
        sql.execute(
          "CREATE TABLE users(id BIGSERIAL PRIMARY KEY,full_name VARCHAR(255),email VARCHAR(255) NOT NULL UNIQUE,password VARCHAR(255) NOT NULL,role VARCHAR(255) CHECK(role IN ('ADMIN','RECRUITER')))"
        );
        for (int n = 0; n < recruiters; n++) sql.execute(
          "INSERT INTO users(full_name,email,password,role) VALUES('Legacy','legacy" +
            n +
            "@test.tld','test-only-hash','RECRUITER')"
        );
        sql.execute(
          "CREATE TABLE candidate(id BIGSERIAL PRIMARY KEY,full_name VARCHAR(255),email VARCHAR(255),phone VARCHAR(255),status VARCHAR(255),created_at TIMESTAMP)"
        );
        sql.execute(
          "INSERT INTO candidate(full_name,email) VALUES('Préservé','preserved@test.tld')"
        );
        sql.execute(
          "CREATE TABLE job_offer(id BIGSERIAL PRIMARY KEY,title VARCHAR(255),description TEXT,required_skills TEXT,location VARCHAR(255),status VARCHAR(255),created_at TIMESTAMP)"
        );
        sql.execute(
          "INSERT INTO job_offer(title,description,required_skills,status) VALUES('Offre préservée','Description','Java','OPEN')"
        );
      }
      var flyway = org.flywaydb.core.Flyway.configure()
        .dataSource(
          postgres.getJdbcUrl(),
          postgres.getUsername(),
          postgres.getPassword()
        )
        .schemas(schema)
        .defaultSchema(schema)
        .baselineOnMigrate(true)
        .baselineVersion("0")
        .table("smartrecruit_schema_history")
        .locations("classpath:db/migration")
        .load();
      assertEquals(4, flyway.migrate().migrationsExecuted);
      assertEquals(0, flyway.migrate().migrationsExecuted);
      try (
        var conn = java.sql.DriverManager.getConnection(
          postgres.getJdbcUrl(),
          postgres.getUsername(),
          postgres.getPassword()
        );
        var sql = conn.createStatement()
      ) {
        sql.execute("SET search_path TO " + schema);
        try (
          var rows = sql.executeQuery(
            "SELECT full_name,owner_id,source FROM candidate"
          )
        ) {
          assertTrue(rows.next());
          assertEquals("Préservé", rows.getString(1));
          assertEquals(
            recruiters == 1 ? 1L : null,
            rows.getObject(2, Long.class)
          );
          assertEquals("UNKNOWN", rows.getString(3));
          assertFalse(rows.next());
        }
        try (
          var rows = sql.executeQuery(
            "SELECT count(*) FROM job_offer WHERE title='Offre préservée'"
          )
        ) {
          rows.next();
          assertEquals(1, rows.getInt(1));
        }
      }
    }
  }

  @Test
  @Order(12)
  void emailChangeRequiresOtpAndRevokesSession() throws Exception {
    String token = (String) req(
      "POST",
      "/api/auth/login",
      null,
      Map.of(
        "email",
        "candidate@smartrecruit.test",
        "password",
        "NewSecurePass123!"
      )
    )
      .map()
      .get("token");
    assertEquals(
      200,
      req(
        "POST",
        "/api/me/email",
        token,
        Map.of("email", "new-candidate@smartrecruit.test")
      ).status
    );
    assertEquals(
      "candidate@smartrecruit.test",
      req("GET", "/api/me", token, null).map().get("email")
    );
    assertEquals(
      400,
      req(
        "POST",
        "/api/me/email/verify",
        token,
        Map.of("email", "another@test.tld", "code", "000000")
      ).status
    );
    assertEquals(
      200,
      req(
        "POST",
        "/api/me/email/verify",
        token,
        Map.of(
          "email",
          "new-candidate@smartrecruit.test",
          "code",
          codes.get("new-candidate@smartrecruit.test")
        )
      ).status
    );
    assertEquals(401, req("GET", "/api/me", token, null).status);
    var login = req(
      "POST",
      "/api/auth/login",
      null,
      Map.of(
        "email",
        "new-candidate@smartrecruit.test",
        "password",
        "NewSecurePass123!"
      )
    );
    assertEquals(200, login.status);
    assertEquals(
      "Candidat modifié",
      req("GET", "/api/me", (String) login.map().get("token"), null)
        .map()
        .get("fullName")
    );
  }

  @Test
  @Order(13)
  void aiExtractionRequiresExactEvidenceAndHandlesQuota() throws Exception {
    var server = com.sun.net.httpserver.HttpServer.create(
      new InetSocketAddress("127.0.0.1", 0),
      0
    );
    String[] response = {
      json.writeValueAsString(
        Map.of(
          "choices",
          List.of(
            Map.of(
              "message",
              Map.of(
                "content",
                "{\"fullName\":{\"value\":\"Alice Test\",\"evidence\":\"CV Alice Test\"},\"phone\":{\"value\":\"0600000000\",\"evidence\":\"Numéro inventé\"}}"
              )
            )
          )
        )
      ),
    };
    int[] status = { 200 };
    server.createContext("/chat/completions", exchange -> {
      byte[] bytes = response[0].getBytes(
        java.nio.charset.StandardCharsets.UTF_8
      );
      exchange.getResponseHeaders().set("Content-Type", "application/json");
      exchange.sendResponseHeaders(status[0], bytes.length);
      try (var out = exchange.getResponseBody()) {
        out.write(bytes);
      }
    });
    server.start();
    try {
      var service = new AiService();
      ReflectionTestUtils.setField(service, "key", "qa-only-key");
      ReflectionTestUtils.setField(service, "model", "qa-model");
      ReflectionTestUtils.setField(
        service,
        "baseUrl",
        "http://127.0.0.1:" + server.getAddress().getPort()
      );
      Map<?, ?> fields = (Map<?, ?>) service
        .extract("CV Alice Test. Compétence Java.")
        .get("fields");
      assertEquals("Alice Test", fields.get("fullName"));
      assertFalse(fields.containsKey("phone"));
      status[0] = 429;
      response[0] = "{\"error\":\"provider-secret-details\"}";
      var failure = assertThrows(
        org.springframework.web.server.ResponseStatusException.class,
        () ->
          service.chat(
            "CV",
            List.of(Map.of("role", "user", "content", "Question"))
          )
      );
      assertEquals(429, failure.getStatusCode().value());
      assertFalse(failure.getReason().contains("provider-secret-details"));
    } finally {
      server.stop(0);
    }
  }

  @Test
  @Order(14)
  void concurrentCandidateProfileAndInvalidJwt() throws Exception {
    String token = account("concurrent@smartrecruit.test", "CANDIDATE");
    var pool = Executors.newFixedThreadPool(2);
    try {
      var first = pool.submit(() ->
        req("GET", "/api/candidate/resumes", token, null)
      );
      var second = pool.submit(() ->
        req("GET", "/api/candidate/recommendations", token, null)
      );
      assertEquals(200, first.get().status);
      assertEquals(200, second.get().status);
    } finally {
      pool.shutdown();
    }
    assertEquals(401, req("GET", "/api/me", "invalid.jwt.value", null).status);
  }

  @Test
  @Order(15)
  void manualCandidateAndUnusedOfferCrud() throws Exception {
    Reply created = req(
      "POST",
      "/api/candidates/full",
      recruiter,
      Map.of(
        "fullName",
        "Manual QA",
        "email",
        "manual@test.tld",
        "jobTitle",
        "Ingénieur",
        "source",
        "MANUAL",
        "notes",
        "Note initiale"
      )
    );
    assertEquals(200, created.status, created.text);
    long id = created.id();
    assertEquals(
      409,
      req(
        "POST",
        "/api/candidates/full",
        recruiter,
        Map.of("fullName", "Doublon", "email", "MANUAL@TEST.TLD")
      ).status
    );
    assertEquals(
      200,
      req(
        "PUT",
        "/api/candidates/" + id + "/details",
        recruiter,
        Map.of(
          "fullName",
          "Manual QA corrigé",
          "phone",
          "+212 600 000 000",
          "notes",
          "Note persistée"
        )
      ).status
    );
    assertTrue(
      req("GET", "/api/candidates/" + id, recruiter, null).text.contains(
        "Note persistée"
      )
    );
    assertEquals(
      400,
      req(
        "PUT",
        "/api/candidates/" + id + "/details",
        recruiter,
        Map.of("phone", "x".repeat(300))
      ).status
    );
    assertEquals(
      400,
      req(
        "POST",
        "/api/candidates/full",
        recruiter,
        Map.of(
          "fullName",
          "Fausse source",
          "email",
          "fake-source@test.tld",
          "source",
          "DIRECT"
        )
      ).status
    );
    assertEquals(
      204,
      req("DELETE", "/api/candidates/" + id, recruiter, null).status
    );
    assertEquals(
      404,
      req("GET", "/api/candidates/" + id, recruiter, null).status
    );
    Reply draft = req(
      "POST",
      "/api/offers/full",
      recruiter,
      Map.of("title", "Offre temporaire QA", "status", "DRAFT")
    );
    assertEquals(200, draft.status, draft.text);
    Reply duplicate = req(
      "POST",
      "/api/offers/" + draft.id() + "/duplicate",
      recruiter,
      Map.of()
    );
    assertEquals(200, duplicate.status);
    assertEquals("DRAFT", duplicate.map().get("status"));
    assertEquals(
      204,
      req("DELETE", "/api/offers/" + duplicate.id(), recruiter, null).status
    );
    assertEquals(
      204,
      req("DELETE", "/api/offers/" + draft.id(), recruiter, null).status
    );
  }
  @Test @Order(17)
  void httpProtocolErrorsKeepTheirStatusInsteadOfBecomingServerErrors() throws Exception {
    assertEquals(404, req("GET", "/api/auth/nonexistent-audit-route", null, null).status);
    assertEquals(405, req("GET", "/api/auth/login", null, null).status);
    var unsupported = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/auth/login"))
      .header("Content-Type", "text/plain").POST(HttpRequest.BodyPublishers.ofString("invalid")).build();
    assertEquals(415, client.send(unsupported, HttpResponse.BodyHandlers.ofString()).statusCode());
    var malformed = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/auth/login"))
      .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString("{broken")).build();
    assertEquals(400, client.send(malformed, HttpResponse.BodyHandlers.ofString()).statusCode());
  }

  HttpResponse<String> uploadAuditDocument(String token, String filename, byte[] bytes) throws Exception {
    String boundary = "AuditBoundary" + UUID.randomUUID().toString().replace("-", "");
    var multipart = new java.io.ByteArrayOutputStream();
    multipart.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" +
      filename + "\"\r\nContent-Type: application/octet-stream\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
    multipart.write(bytes);
    multipart.write(("\r\n--" + boundary + "--\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
    var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/candidate/resumes"))
      .header("Authorization", "Bearer " + token).header("Content-Type", "multipart/form-data; boundary=" + boundary)
      .POST(HttpRequest.BodyPublishers.ofByteArray(multipart.toByteArray())).build();
    return client.send(request, HttpResponse.BodyHandlers.ofString());
  }

  @Test @Order(18)
  void docxUploadDownloadAndRejectedDocumentsDoNotCorruptTheDossier() throws Exception {
    String owner = account("docx-audit@smartrecruit.test", "CANDIDATE");
    byte[] bytes;
    try (var doc = new org.apache.poi.xwpf.usermodel.XWPFDocument(); var out = new java.io.ByteArrayOutputStream()) {
      doc.createParagraph().createRun().setText("CV fictif : Études en ingénierie. Java PostgreSQL.");
      doc.write(out);
      bytes = out.toByteArray();
    }
    var uploaded = uploadAuditDocument(owner, "cv-audit.docx", bytes);
    assertEquals(200, uploaded.statusCode(), uploaded.body());
    assertTrue(uploaded.body().contains("Java"));
    long id = ((Number) json.readValue(uploaded.body(), Map.class).get("id")).longValue();
    var download = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/resumes/" + id + "/download"))
      .header("Authorization", "Bearer " + owner).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    assertEquals(200, download.statusCode());
    assertArrayEquals(bytes, download.body());
    assertTrue(download.headers().firstValue("Content-Disposition").orElse("").contains("attachment"));
    assertEquals(401, req("GET", "/api/resumes/" + id + "/download", null, null).status);
    String stranger = account("foreign-docx-audit@smartrecruit.test", "CANDIDATE");
    assertEquals(404, req("GET", "/api/resumes/" + id + "/download", stranger, null).status);
    assertEquals(422, uploadAuditDocument(owner, "fake.pdf", "not a pdf".getBytes()).statusCode());
    assertEquals(422, uploadAuditDocument(owner, "fake.docx", "not a docx".getBytes()).statusCode());
    assertEquals(400, uploadAuditDocument(owner, "empty.pdf", new byte[0]).statusCode());
    assertEquals(400, uploadAuditDocument(owner, "cv.html", "<script>bad()</script>".getBytes()).statusCode());
    assertEquals(1, json.readValue(req("GET", "/api/candidate/resumes", owner, null).text, List.class).size());
  }

  @Test @Order(19)
  void lockStartsOnFifthFailureAndAnExpiredLockAllowsAFreshWindow() throws Exception {
    String email = "login-window@smartrecruit.test";
    account(email, "RECRUITER");
    var user = users.findByEmail(email).orElseThrow();
    user.setFailedLogins(4);
    users.saveAndFlush(user);
    var incorrect = Map.of("email", email, "password", "IncorrectTestPassword!");
    var correct = Map.of("email", email.toUpperCase(Locale.ROOT), "password", "SecureTestPass123!");
    var blocked = req("POST", "/api/auth/login", null, incorrect);
    assertEquals(429, blocked.status);
    assertTrue(blocked.text.contains("15 minutes"));
    assertEquals(429, req("POST", "/api/auth/login", null, correct).status);
    user = users.findByEmail(email).orElseThrow();
    assertEquals(5, user.getFailedLogins());
    assertTrue(user.getLockedUntil().isAfter(LocalDateTime.now()));
    user.setLockedUntil(LocalDateTime.now().minusSeconds(1));
    users.saveAndFlush(user);
    assertEquals(401, req("POST", "/api/auth/login", null, incorrect).status);
    user = users.findByEmail(email).orElseThrow();
    assertEquals(1, user.getFailedLogins());
    assertNull(user.getLockedUntil());
    assertEquals(200, req("POST", "/api/auth/login", null, correct).status);
    assertEquals(0, users.findByEmail(email).orElseThrow().getFailedLogins());
  }

  @Test @Order(20)
  void passwordChangeClearsPreviousFailuresAndRevokesTheOldSession() throws Exception {
    String email = "change-credentials@smartrecruit.test";
    String token = account(email, "RECRUITER");
    var user = users.findByEmail(email).orElseThrow();
    user.setFailedLogins(3);
    users.saveAndFlush(user);
    String replacement = "Changed QA Password!";
    assertEquals(200, req("PUT", "/api/me/password", token, Map.of(
      "currentPassword", "SecureTestPass123!", "newPassword", replacement)).status);
    assertEquals(0, users.findByEmail(email).orElseThrow().getFailedLogins());
    assertEquals(401, req("GET", "/api/me", token, null).status);
    assertEquals(200, req("POST", "/api/auth/login", null, Map.of(
      "email", email, "password", replacement)).status);
  }

  @Test @Order(16)
  void sharedProfileAppearsOnlyForChosenRecruiter() throws Exception {
    String token = account("shared-profile@smartrecruit.test", "CANDIDATE");
    long recruiterId = users.findByEmail("recruiter@smartrecruit.test").orElseThrow().getId();
    Reply shared = req("POST", "/api/candidate/recruiters/"+recruiterId+"/profile", token, Map.of());
    assertEquals(200, shared.status, shared.text);
    String mine = req("GET", "/api/candidates", recruiter, null).text;
    assertTrue(mine.contains("shared-profile@smartrecruit.test"));
    assertFalse(req("GET", "/api/candidates", other, null).text.contains("shared-profile@smartrecruit.test"));
    assertEquals(200, req("POST", "/api/candidate/recruiters/"+recruiterId+"/profile", token, Map.of()).status);
    assertEquals(1, java.util.regex.Pattern.compile("shared-profile@smartrecruit.test").matcher(req("GET", "/api/candidates", recruiter, null).text).results().count());
    assertEquals(403, req("POST", "/api/candidate/recruiters/"+recruiterId+"/profile", recruiter, Map.of()).status);
    assertEquals(200, req("DELETE", "/api/candidate/recruiters/"+recruiterId+"/profile", token, null).status);
    assertFalse(req("GET", "/api/candidates", recruiter, null).text.contains("shared-profile@smartrecruit.test"));
  }

  // These scenarios test business actions. Registration and OTP have their own
  // tests and a shared per-minute limit that must remain enabled.
  private String fixtureSession(String email, Role role) {
    User user = users.saveAndFlush(User.builder()
      .email(email).fullName("Compte de test").role(role).emailVerified(true)
      .password(UUID.randomUUID().toString()).build());
    return jwt.generateToken(user);
  }

  @Test @Order(24)
  void linkedProfileCannotBeWithdrawnAsAnIndependentShare() throws Exception {
    String ownerEmail = "sharing-owner@smartrecruit.test";
    String owner = fixtureSession(ownerEmail, Role.RECRUITER);
    long ownerId = users.findByEmail(ownerEmail).orElseThrow().getId();
    String candidate = fixtureSession("sharing-guest@smartrecruit.test", Role.CANDIDATE);
    String path = "/api/candidate/recruiters/" + ownerId + "/profile";
    assertEquals(200, req("POST", path, candidate, Map.of()).status);
    assertTrue(canUnshare(candidate, ownerId));
    long offer = req("POST", "/api/offers/full", owner, Map.of(
      "title", "Java", "description", "Service Java", "requiredSkills", "Java", "status", "OPEN"
    )).id();
    long profile = json.readTree(req("GET", "/api/candidates", owner, null).text).get(0).get("id").asLong();
    assertEquals(200, req("POST", "/api/applications", owner,
      Map.of("offerId", offer, "candidateId", profile)).status);
    assertFalse(canUnshare(candidate, ownerId));
    assertEquals(409, req("DELETE", path, candidate, null).status);
  }

  private boolean canUnshare(String token, long ownerId) throws Exception {
    var list = json.readTree(req("GET", "/api/candidate/recruiters", token, null).text);
    for (var item : list) {
      if (item.get("id").asLong() == ownerId) {
        assertTrue(item.get("shared").asBoolean());
        return item.get("canUnshare").asBoolean();
      }
    }
    throw new AssertionError("Recruteur absent");
  }

  private record CalendarFixture(String token, long offer, long person) {
    Map<String, Object> slot(String time) {
      return Map.of("offerId", offer, "candidateId", person, "startsAt", time);
    }
  }

  private CalendarFixture calendar(String tag) throws Exception {
    String token = fixtureSession("calendar-" + tag + "@smartrecruit.test", Role.RECRUITER);
    long offer = req("POST", "/api/offers/full", token, Map.of(
      "title", "Java", "description", "Service Java", "requiredSkills", "Java", "status", "OPEN"
    )).id();
    long person = req("POST", "/api/candidates/full", token, Map.of(
      "fullName", "Profil calendrier", "email", tag + "@example.org"
    )).id();
    Reply associated = req("POST", "/api/applications", token, Map.of("offerId", offer, "candidateId", person));
    assertEquals(200, associated.status, associated.text);
    return new CalendarFixture(token, offer, person);
  }

  @Test @Order(25)
  void authThrottleEnforcesTheWindowWithoutBlockingBusinessRequests() throws Exception {
    var throttle = new AuthThrottle();
    for (int i = 1; i <= 62; i++) {
      String route = i <= 61 ? "/api/auth/login" : "/api/health";
      var request = new org.springframework.mock.web.MockHttpServletRequest("POST", route);
      var response = new org.springframework.mock.web.MockHttpServletResponse();
      throttle.doFilter(request, response, (req, res) -> response.setStatus(204));
      assertEquals(i == 61 ? 429 : 204, response.getStatus());
    }
  }

  @Test @Order(21)
  void interviewInvalidDatesReturnAnActionableClientError() throws Exception {
    var c = calendar("dates");
    for (String date : List.of("", "2027-02-30T09:00", "invalide")) {
      Reply invalid = req("POST", "/api/interviews", c.token, c.slot(date));
      assertEquals(400, invalid.status, invalid.text);
    }
    var missing = Map.of("offerId", c.offer, "candidateId", c.person);
    assertEquals(400, req("POST", "/api/interviews", c.token, missing).status);
    var slot = c.slot(LocalDateTime.now().plusDays(1).toString());
    long id = req("POST", "/api/interviews", c.token, slot).id();
    assertEquals(400, req("PUT", "/api/interviews/" + id, c.token, Map.of()).status);
  }

  @Test @Order(22)
  void interviewCancellationIsFinalAndReleasesItsSlot() throws Exception {
    var c = calendar("cancel");
    var slot = c.slot(LocalDateTime.now().plusDays(1).toString());
    String path = "/api/interviews/" + req("POST", "/api/interviews", c.token, slot).id();
    assertEquals(200, req("DELETE", path, c.token, null).status);
    assertEquals(200, req("DELETE", path, c.token, null).status);
    assertEquals(409, req("PUT", path, c.token, slot).status);
    assertEquals(409, req("POST", path + "/confirm", c.token, Map.of()).status);
    assertEquals(200, req("POST", "/api/interviews", c.token, slot).status);
  }

  @Test @Order(23)
  void interviewCompetingRequestsReserveOnlyOneHour() throws Exception {
    var c = calendar("race");
    var time = LocalDateTime.now().plusDays(1).withSecond(0).withNano(0);
    var gate = new CountDownLatch(1);
    var pool = Executors.newFixedThreadPool(4);
    try {
      var futures = new ArrayList<Future<Integer>>();
      for (int i = 0; i < 4; i++) futures.add(pool.submit(() -> {
        gate.await();
        return req("POST", "/api/interviews", c.token, c.slot(time.toString())).status;
      }));
      gate.countDown();
      var results = new ArrayList<Integer>();
      for (var task : futures) results.add(task.get(25, TimeUnit.SECONDS));
      Collections.sort(results);
      assertEquals(List.of(200, 409, 409, 409), results);
    } finally {
      pool.shutdownNow();
    }
    assertEquals(409, req("POST", "/api/interviews", c.token, c.slot(time.plusMinutes(59).toString())).status);
    assertEquals(200, req("POST", "/api/interviews", c.token, c.slot(time.plusHours(1).toString())).status);
  }


  @Autowired org.springframework.security.crypto.password.PasswordEncoder encoder;
  @Autowired ClosureReceipts receipts;
  @Autowired org.springframework.jdbc.core.JdbcTemplate db;
  final Map<String, String> delivered = new HashMap<>();
  static final String REQUEST = "/api/me/closure/request", CONFIRM = "/api/me/closure/confirm";
  static final String PASSWORD = "Local-Closure-Test-016!";

  private void setPassword(String email) {
    var u = users.findByEmail(email).orElseThrow();
    u.setPassword(encoder.encode(PASSWORD));
    users.saveAndFlush(u);
  }

  @Test @Order(31)
  void deleteRecruiterRequiresOwnCodeAndPreservesApplications() throws Exception {
    var team = calendar("departure");
    var email = "calendar-departure@smartrecruit.test";
    setPassword(email);
    String token = team.token();
    assertEquals(200, req("POST", "/api/interviews", token,
      team.slot(LocalDateTime.now().plusDays(4).withNano(0).toString())).status);
    assertEquals(401, req("POST", REQUEST, null, Map.of("action","DELETE","password",PASSWORD)).status);
    assertEquals(403, req("POST", REQUEST, token, Map.of("action","ARCHIVE","password",PASSWORD)).status);
    assertEquals(400, req("POST", REQUEST, token, Map.of("action","DELETE","password","wrong")).status);
    assertFalse(codes.containsKey(email));
    var input = Map.of("action","DELETE","password",PASSWORD);
    assertEquals(200, req("POST", REQUEST, token, input).status);
    assertEquals(429, req("POST", REQUEST, token, input).status);
    String code = codes.get(email);
    String bad = code.equals("000000") ? "111111" : "000000";
    assertEquals(400, req("POST", CONFIRM, token, Map.of("action","DELETE","code",bad)).status);
    assertEquals(1, db.queryForObject("select attempts from otp_challenges where email=?", Integer.class,email));
    assertTrue(users.findByEmail(email).isPresent());
    var proof = Map.of("action","DELETE","code",code);
    assertEquals(200, req("POST", CONFIRM, token, proof).status);
    assertTrue(users.findByEmail(email).isEmpty());
    assertEquals(401, req("POST", CONFIRM, token, proof).status);
    assertEquals("ARCHIVED", offers.findById(team.offer()).orElseThrow().getStatus());
    assertEquals("ARCHIVED", db.queryForObject("select status from job_applications where offer_id=?", String.class,team.offer()));
    assertEquals("CANCELLED", db.queryForObject("select status from interviews where offer_id=?", String.class,team.offer()));
    assertTrue(delivered.isEmpty());
    receipts.deliver();
    assertTrue(delivered.get(email).contains("supprimé"));
    assertEquals(0, db.queryForObject("select count(*) from closure_receipts", Integer.class));
  }

  @Test @Order(32)
  void archiveCandidateRetainsHistoryRevokesSessionsAndRetriesReceipt() throws Exception {
    String email = "archive@smartrecruit.test";
    String token = fixtureSession(email, Role.CANDIDATE);
    setPassword(email);
    var user = users.findByEmail(email).orElseThrow();
    var second = jwt.generateToken(user);
    assertEquals(200, req("GET","/api/candidate/resumes",token,null).status);
    assertEquals(403, req("POST", REQUEST, token, Map.of("action","DELETE","password",PASSWORD)).status);
    assertEquals(200, req("POST", REQUEST, token, Map.of("action","ARCHIVE","password",PASSWORD)).status);
    assertEquals(403, req("POST", CONFIRM, token, Map.of("action","DELETE","code",codes.get(email))).status);
    assertEquals(200, req("POST", CONFIRM, token, Map.of("action","ARCHIVE","code",codes.get(email))).status);
    var archived = users.findByEmail(email).orElseThrow();
    assertTrue(archived.isDisabled());
    assertNotNull(archived.getArchivedAt());
    assertEquals(1, db.queryForObject("select count(*) from candidate where account_id=?", Integer.class,user.getId()));
    assertEquals(401, req("GET","/api/me",second,null).status);
    assertEquals(401, req("POST","/api/auth/login",null,Map.of("email",email,"password",PASSWORD)).status);
    assertEquals(0, db.queryForObject("select count(*) from otp_challenges where email=?", Integer.class,email));
    doThrow(new org.springframework.mail.MailSendException("SMTP test")).when(mail).send(any(MimeMessage.class));
    receipts.deliver();
    assertEquals(1, db.queryForObject("select attempts from closure_receipts where recipient=?",Integer.class,email));
    capture();
    db.update("update closure_receipts set due_at=now() where recipient=?",email);
    receipts.deliver();
    assertTrue(delivered.get(email).contains("archivé"));
  }

  @Test @Order(33)
  void unsuccessfulDeliveryDoesNotCloseAccountOrLeaveChallenge() throws Exception {
    String email = "undelivered@smartrecruit.test";
    String token = fixtureSession(email, Role.CANDIDATE);
    setPassword(email);
    doThrow(new org.springframework.mail.MailSendException("SMTP test")).when(mail).send(any(MimeMessage.class));
    assertEquals(503, req("POST", REQUEST, token, Map.of("action","ARCHIVE","password",PASSWORD)).status);
    assertEquals(200, req("GET","/api/me",token,null).status);
    assertEquals(0, db.queryForObject("select count(*) from otp_challenges where email=?", Integer.class,email));
  }

  @Autowired
  com.smartrecruit.repository.MatchRecordRepository practiceMatches;

  @Test @Order(34)
  void boardOnlyReportsTheOwnersActualScore() throws Exception {
    var first = calendar("board");
    var other = calendar("other-board");
    var match = new com.smartrecruit.model.MatchRecord();
    match.setOfferId(first.offer);
    match.setCandidateId(first.person);
    match.setScore(73);
    practiceMatches.saveAndFlush(match);
    var rows = json.readTree(req("GET", "/api/applications", first.token, null).text);
    assertEquals(1, rows.size());
    assertEquals(73, rows.get(0).get("score").asInt());
    var hidden = json.readTree(req("GET", "/api/applications", other.token, null).text);
    assertEquals(1, hidden.size());
    assertFalse(hidden.get(0).has("score"));
  }

  @Test @Order(35)
  void practiceIsPrivateAndRestrictedToPublishedOffers() throws Exception {
    var owner = calendar("practice");
    String guest = fixtureSession("practice@smartrecruit.test", Role.CANDIDATE);
    String base = "/api/candidate/simulation/";
    var start = Map.of("offerId", owner.offer, "useAi", false);
    assertEquals(403, req("POST", base + "start", owner.token, start).status);
    assertEquals(404, req("POST", base + "start", guest, Map.of("offerId", 99999999)).status);
    var result = req("POST", base + "start", guest, start);
    assertEquals(200, result.status, result.text);
    var session = json.readTree(result.text);
    assertEquals(5, session.get("questions").size());
    assertTrue(session.get("questions").get(1).asText().contains("Java"));
    assertFalse(session.get("generated").asBoolean());
    var input = new HashMap<String, Object>();
    input.put("offerId", owner.offer);
    input.put("step", 2);
    input.put("question", "Quel projet ?");
    input.put("answer", "Mon exemple confidentiel de simulation.");
    assertEquals(403, req("POST", base + "review", owner.token, input).status);
    var review = req("POST", base + "review", guest, input);
    assertEquals(200, review.status, review.text);
    assertTrue(review.text.contains("technique"));
    assertFalse(req("GET", "/api/applications", owner.token, null).text.contains("confidentiel"));
    input.put("step", 6);
    assertEquals(400, req("POST", base + "review", guest, input).status);
    input.put("step", 1);
    input.put("answer", "  ");
    assertEquals(400, req("POST", base + "review", guest, input).status);
    input.put("answer", "x".repeat(2001));
    assertEquals(400, req("POST", base + "review", guest, input).status);
    var offer = offers.findById(owner.offer).orElseThrow();
    offer.setStatus("CLOSED");
    offers.saveAndFlush(offer);
    assertEquals(404, req("POST", base + "start", guest, start).status);
  }

  @Test @Order(36)
  void removeHistoryIsAtomicAndOwnerScoped() throws Exception {
    var team = calendar("removal");
    var foreign = calendar("foreign-removal");
    String route = "/api/candidates/removal";
    var confirmed = Map.of("ids",List.of(team.person()),"confirmHistory",true);
    var mixed = Map.of("ids",List.of(team.person(),foreign.person()),"confirmHistory",true);
    assertEquals(404, req("POST",route,team.token(),mixed).status);
    assertEquals(400, req("POST",route,team.token(),Map.of("ids",List.of(team.person()),"confirmHistory",false)).status);
    assertEquals(404, req("POST",route,foreign.token(),confirmed).status);
    assertEquals(409, req("DELETE","/api/candidates/"+team.person(),team.token(),null).status);
    db.update("insert into match_records(candidate_id,offer_id,score) values(?,?,75)",team.person(),team.offer());
    db.update("insert into interviews(candidate_id,offer_id,owner_id) select candidate_id,offer_id,owner_id from job_applications where candidate_id=?",team.person());
    String key=UUID.randomUUID()+"_sample.pdf";
    Path file=Files.createDirectories(Path.of("target/test-uploads")).resolve(key);
    Files.writeString(file,"sample");
    db.update("insert into resume(candidate_id,file_path) values(?,?)",team.person(),key);
    for(String table:List.of("job_applications","resume","match_records","interviews"))
      assertEquals(1,db.queryForObject("select count(*) from "+table+" where candidate_id=?",Integer.class,team.person()));
    Reply deleted=req("POST",route,team.token(),confirmed);
    assertEquals(204,deleted.status,deleted.text);
    assertFalse(Files.exists(file));
    for(String table:List.of("job_applications","resume","match_records","interviews"))
      assertEquals(0,db.queryForObject("select count(*) from "+table+" where candidate_id=?",Integer.class,team.person()));
    assertEquals(404,req("GET","/api/candidates/"+team.person(),team.token(),null).status);
    assertEquals(200,req("GET","/api/candidates/"+foreign.person(),foreign.token(),null).status);
  }

  @Test @Order(37)
  void latestPrivateCvIsSuggestedAndSurvivesRecruiterRemoval() throws Exception {
    String owner = fixtureSession("cv-owner@smartrecruit.test", Role.RECRUITER);
    String guest = fixtureSession("cv-guest@smartrecruit.test", Role.CANDIDATE);
    String otherGuest = fixtureSession("cv-neighbour@smartrecruit.test", Role.CANDIDATE);
    String suggestions = "/api/candidate/profile-from-cv";
    assertEquals(403, req("GET",suggestions,owner,null).status);
    assertEquals("{}",req("GET",suggestions,guest,null).text);
    req("GET","/api/candidate/resumes",guest,null);
    long account = users.findByEmail("cv-guest@smartrecruit.test").orElseThrow().getId();
    long personal = db.queryForObject("select id from candidate where account_id=? and owner_id is null",Long.class,account);
    String key=UUID.randomUUID()+"_private.pdf";
    Path file=Files.createDirectories(Path.of("target/test-uploads")).resolve(key);
    Files.writeString(file,"private");
    db.update("insert into resume(candidate_id,file_path,extracted_text) values(?,?,?)",personal,key,"Ville : Tanger");
    db.update("insert into resume(candidate_id,file_path,extracted_text) values(?,?,?)",personal,UUID.randomUUID()+"_new.pdf","Ville : Rabat");
    assertEquals("Rabat",req("GET",suggestions,guest,null).map().get("location"));
    assertEquals("{}",req("GET",suggestions,otherGuest,null).text);
    assertNull(users.findById(account).orElseThrow().getLocation());
    long recruiterId = users.findByEmail("cv-owner@smartrecruit.test").orElseThrow().getId();
    assertEquals(200,req("POST","/api/candidate/recruiters/"+recruiterId+"/profile",guest,Map.of()).status);
    long id=json.readTree(req("GET","/api/candidates",owner,null).text).get(0).get("id").asLong();
    var body=Map.of("ids",List.of(id),"confirmHistory",true);
    assertEquals(403,req("POST","/api/candidates/removal",guest,body).status);
    assertEquals(204,req("POST","/api/candidates/removal",owner,body).status);
    assertTrue(Files.exists(file));
    assertEquals("Rabat",req("GET",suggestions,guest,null).map().get("location"));
    Files.deleteIfExists(file);
  }
}
