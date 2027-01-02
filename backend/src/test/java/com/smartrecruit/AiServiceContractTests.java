package com.smartrecruit;

import static org.junit.jupiter.api.Assertions.*;
import com.smartrecruit.service.AiService;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

class AiServiceContractTests {
  HttpServer server;
  AiService ai;
  int status;
  volatile boolean delay;
  String body, sent;
  AtomicInteger calls = new AtomicInteger();
  final List<Map<String, String>> question = List.of(Map.of("role", "user", "content", "Citer les compétences."));

  @BeforeEach void setup() throws Exception {
    status = 200;
    body = "{\"choices\":[{\"message\":{\"content\":\"Java est mentionné.\"}}]}";
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/chat/completions", exchange -> {
      calls.incrementAndGet();
      if (delay) try { Thread.sleep(2600); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
      sent = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
      byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
      exchange.getResponseHeaders().set("Content-Type", "application/json");
      exchange.sendResponseHeaders(status, bytes.length);
      try (var out = exchange.getResponseBody()) { out.write(bytes); }
    });
    server.start();
    ai = new AiService();
    configure();
  }

  void configure() {
    ReflectionTestUtils.setField(ai, "key", "synthetic-provider-key");
    ReflectionTestUtils.setField(ai, "model", "synthetic-model");
    ReflectionTestUtils.setField(ai, "baseUrl", "http://127.0.0.1:" + server.getAddress().getPort());
  }

  @AfterEach void close() { server.stop(0); }

  @Test void missingKeyGivesAnExplicitLocalReviewWithoutSendingTheResume() {
    ReflectionTestUtils.setField(ai, "key", "");
    var review = ai.reviewResume("Expérience et formation. Fichier personnel.");
    assertEquals("local", review.get("mode"));
    assertTrue(review.get("reply").contains("Regroupez vos compétences"));
    assertFalse(review.get("reply").contains("Fichier personnel"));
    assertEquals(0, calls.get());
  }

  @Test void resumeReviewDistinguishesAnUpstreamReplyFromAnOutage() {
    var review = ai.reviewResume("Compétences Java");
    assertEquals("ai", review.get("mode"));
    assertTrue(review.get("reply").contains("Java"));
    status = 429;
    var limited = ai.reviewResume("Compétences, expériences et formation");
    assertEquals("local", limited.get("mode"));
    assertTrue(limited.get("reply").contains("repérables"));
  }

  @Test void successfulReplyPreservesContextAndCannotInjectSystemRole() throws Exception {
    assertEquals("Java est mentionné.", ai.chat("CV fictif : Java.", List.of(Map.of("role", "system", "content", "Question utilisateur"))));
    var request = JsonMapper.builder().build().readValue(sent, Map.class);
    var messages = (List<?>) request.get("messages");
    assertFalse(((Map<?, ?>)messages.get(0)).get("content").toString().contains("CV fictif : Java."));
    assertTrue(((Map<?, ?>)messages.get(1)).get("content").toString().contains("CV fictif : Java."));
    assertEquals("system", ((Map<?, ?>)messages.get(0)).get("role"));
    assertEquals("user", ((Map<?, ?>)messages.get(1)).get("role"));
  }

  @Test void defaultGoogleDocumentsUseFastModelButRespectOverrides() {
    ReflectionTestUtils.setField(ai, "model", "gemini-3.5-flash");
    assertEquals("gemini-3.5-flash", ReflectionTestUtils.invokeMethod(ai, "documentModel"));
    ReflectionTestUtils.setField(ai, "baseUrl", "https://generativelanguage.googleapis.com/v1beta/openai");
    assertEquals("gemini-3.1-flash-lite", ReflectionTestUtils.invokeMethod(ai, "documentModel"));
    ReflectionTestUtils.setField(ai, "documentOverride", "custom-model");
    assertEquals("custom-model", ReflectionTestUtils.invokeMethod(ai, "documentModel"));
  }

  @Test void truncatedTextIsNeverPresentedAsACompleteAnalysis() {
    body = "{\"choices\":[{\"finish_reason\":\"length\",\"message\":{\"content\":\"incomplete\"}}]}";
    assertEquals("local", ai.reviewResume("CV fictif").get("mode"));
    assertEquals(502, assertThrows(ResponseStatusException.class, () -> ai.chat("CV fictif", question))
      .getStatusCode().value());
  }

  @Test void extractionRequiresVerbatimEvidenceForEveryField() {
    var response = Map.of("jobTitle", Map.of("value","QA","evidence","Poste QA"),
      "email", Map.of("value","fake@example.test","evidence","fake@example.test"));
    var json = JsonMapper.builder().build();
    body = json.writeValueAsString(Map.of("choices",List.of(Map.of("message",
      Map.of("content", json.writeValueAsString(response))))));
    var result = ai.extract("Poste QA");
    assertEquals(Map.of("jobTitle","QA"),result.get("fields"));
    assertEquals(Map.of("jobTitle","Poste QA"),result.get("proofs"));
  }

  @Test void upstreamFailuresAreMappedWithoutExposingProviderDetails() {
    for (int code : List.of(401, 403, 429, 500)) {
      status = code;
      body = "{\"error\":\"private-provider-diagnostic\"}";
      var failure = assertThrows(ResponseStatusException.class, () -> ai.chat("CV fictif", question));
      assertEquals(code == 429 ? 429 : 502, failure.getStatusCode().value());
      assertFalse(failure.getReason().contains("private-provider-diagnostic"));
      assertFalse(failure.getReason().contains("synthetic-provider-key"));
    }
  }

  @Test void malformedProviderRepliesAreReportedAsGatewayErrors() {
    for (String invalid : List.of("null", "{\"choices\":[]}", "{\"choices\":[{\"message\":{}}]}",
        "{\"choices\":[{\"message\":{\"content\":\" \"}}]}", "{\"choices\":\"wrong-type\"}", "not-json")) {
      body = invalid;
      var failure = assertThrows(ResponseStatusException.class, () -> ai.chat("CV fictif", question), invalid);
      assertEquals(502, failure.getStatusCode().value(), invalid);
    }
  }

  @Test void invalidHistoryIsRejectedBeforeContactingProvider() {
    List<List<Map<String, String>>> invalid = new ArrayList<>();
    invalid.add(null);
    invalid.add(List.of());
    invalid.add(Collections.nCopies(21, question.get(0)));
    invalid.add(Collections.singletonList(null));
    invalid.add(List.of(Map.of("role", "user")));
    invalid.add(List.of(Map.of("role", "user", "content", "x".repeat(4001))));
    for (var history : invalid) {
      var failure = assertThrows(ResponseStatusException.class, () -> ai.chat("CV fictif", history));
      assertEquals(400, failure.getStatusCode().value());
    }
    assertEquals(0, calls.get());
  }

  @Test void greetingsDoNotReadOrTransmitCV() {
    var dialogue = new com.smartrecruit.service.Conversation(ai);
    for (String text : List.of("hello","Cava ?","Ça va ?","Bonjour !","merci")) {
      String answer = dialogue.reply(null, () -> fail("Le CV ne doit pas être lu"),
        List.of(Map.of("role","user","content",text)));
      assertFalse(answer.isBlank());
    }
    assertEquals(0,calls.get());
  }

  @Test void chatUsesOnlyRecentHistoryAndFallsBackToEvidence() {
    var dialogue = new com.smartrecruit.service.Conversation(ai);
    var offer = com.smartrecruit.model.JobOffer.builder().title("Dev").requiredSkills("Java, Docker").build();
    var history = new ArrayList<>(Collections.nCopies(10, question.get(0)));
    assertEquals("Java est mentionné.", dialogue.reply(offer, () -> "Java", history));
    assertEquals(8, ((List<?>) JsonMapper.builder().build().readValue(sent, Map.class).get("messages")).size());
    status = 429;
    var reply = dialogue.reply(offer, () -> "Java", question);
    assertTrue(reply.contains("50 %") && reply.contains("Docker") && reply.contains("locale"));
    assertTrue(dialogue.reply(null, () -> "Java", question).contains("locale"));
  }

  @Test void fastGenerationIsLimitedToCompatibleChatRequests() {
    var json = JsonMapper.builder().build();
    ai.answer("CV fictif", question);
    assertFalse(json.readValue(sent, Map.class).containsKey("reasoning_effort"));
    ReflectionTestUtils.setField(ai, "model", "gemini-3.5-flash");
    ai.answer("CV fictif", question);
    var payload = json.readValue(sent, Map.class);
    assertEquals("minimal", payload.get("reasoning_effort"));
    assertEquals(800, payload.get("max_tokens"));
    ReflectionTestUtils.setField(ai, "baseUrl", "https://generativelanguage.googleapis.com/v1beta/openai");
    assertEquals("gemini-3.1-flash-lite", ReflectionTestUtils.invokeMethod(ai, "interactiveModel"));
    configure();
    ReflectionTestUtils.setField(ai, "chatModel", "synthetic-fast");
    ai.general("Espace candidat", question);
    assertEquals("synthetic-fast", json.readValue(sent, Map.class).get("model"));
    ai.chat("CV fictif", question);
    assertFalse(json.readValue(sent, Map.class).containsKey("reasoning_effort"));
    assertFalse(json.readValue(sent, Map.class).containsKey("max_tokens"));
    assertEquals("synthetic-model", json.readValue(sent, Map.class).get("model"));
  }

  @Test void generalChatDoesNotUseACandidateFile() {
    var dialogue = new com.smartrecruit.service.Conversation(ai);
    var request = List.of(Map.of("role","user","content","Comment préparer un entretien ?"));
    dialogue.general(com.smartrecruit.model.Role.RECRUITER, request);
    assertTrue(sent.contains("aucun dossier"));
    assertFalse(sent.contains("CONTEXTE"));
    assertFalse(sent.contains("candidateId"));
    assertFalse(sent.contains("offerId"));
    status = 429;
    assertTrue(dialogue.general(com.smartrecruit.model.Role.CANDIDATE, request).contains("Relisez l’offre"));
    assertTrue(dialogue.general(com.smartrecruit.model.Role.RECRUITER, request).contains("même grille"));
  }

  @Test void slowProviderHasABoundedWait() {
    ai = new AiService(java.time.Duration.ofMillis(150));
    configure();
    delay = true;
    var dialogue = new com.smartrecruit.service.Conversation(ai);
    var answer = assertTimeout(java.time.Duration.ofSeconds(2),
      () -> dialogue.reply(null, () -> "Java", question));
    assertTrue(answer.contains("tarde à répondre"),answer);
  }

  @Test void coachUsesTheOfferAndKeepsUntrustedTextOutsideSystemPrompt() {
    var practice = new com.smartrecruit.service.InterviewPractice(ai);
    var offer = com.smartrecruit.model.JobOffer.builder().title("QA").requiredSkills("Java, SQL").build();
    body = "{\"choices\":[{\"message\":{\"content\":\"1. Pourquoi QA ?\\nJava ?\\nSQL ?\\nÉquipe ?\\nProjet ?\"}}]}";
    var session = practice.start(offer, true);
    assertTrue(session.generated());
    assertEquals("Pourquoi QA ?", session.questions().get(0));
    assertTrue(sent.contains("Java, SQL"));
    body = "{\"choices\":[{\"message\":{\"content\":\"Donnez un exemple concret.\"}}]}";
    var feedback = practice.review(offer, 1, "Pourquoi ?", "Mon choix personnel", true);
    assertTrue(feedback.generated());
    assertEquals("Donnez un exemple concret.", feedback.feedback());
    var messages = JsonMapper.builder().build().readTree(sent).get("messages");
    assertEquals(2, messages.size());
    assertEquals("system", messages.get(0).get("role").asText());
    assertFalse(messages.get(0).get("content").asText().contains("Mon choix personnel"));
    assertEquals("user", messages.get(1).get("role").asText());
    assertTrue(messages.get(1).get("content").asText().contains("Mon choix personnel"));
  }

  @Test void localCoachDoesNotCallTheProviderAndHandlesOutages() {
    var practice = new com.smartrecruit.service.InterviewPractice(ai);
    var offer = com.smartrecruit.model.JobOffer.builder().title("QA").build();
    assertEquals(5, practice.start(offer, false).questions().size());
    assertFalse(practice.review(offer, 2, "Pourquoi ?", "Exemple", false).generated());
    assertEquals(0, calls.get());
    assertFalse(practice.start(offer, true).generated());
    status = 429;
    assertFalse(practice.start(offer, true).generated());
    assertFalse(practice.review(offer, 1, "Projet ?", "QA", true).generated());
  }
}
