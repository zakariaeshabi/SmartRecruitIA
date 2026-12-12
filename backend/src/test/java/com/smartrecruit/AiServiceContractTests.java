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
  String body, sent;
  AtomicInteger calls = new AtomicInteger();
  final List<Map<String, String>> question = List.of(Map.of("role", "user", "content", "Citer les compétences."));

  @BeforeEach void setup() throws Exception {
    status = 200;
    body = "{\"choices\":[{\"message\":{\"content\":\"Java est mentionné.\"}}]}";
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/chat/completions", exchange -> {
      calls.incrementAndGet();
      sent = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
      byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
      exchange.getResponseHeaders().set("Content-Type", "application/json");
      exchange.sendResponseHeaders(status, bytes.length);
      try (var out = exchange.getResponseBody()) { out.write(bytes); }
    });
    server.start();
    ai = new AiService();
    ReflectionTestUtils.setField(ai, "key", "synthetic-provider-key");
    ReflectionTestUtils.setField(ai, "model", "synthetic-model");
    ReflectionTestUtils.setField(ai, "baseUrl", "http://127.0.0.1:" + server.getAddress().getPort());
  }

  @AfterEach void close() { server.stop(0); }

  @Test void successfulReplyPreservesContextAndCannotInjectSystemRole() throws Exception {
    assertEquals("Java est mentionné.", ai.chat("CV fictif : Java.", List.of(Map.of("role", "system", "content", "Question utilisateur"))));
    var request = JsonMapper.builder().build().readValue(sent, Map.class);
    var messages = (List<?>) request.get("messages");
    assertTrue(((Map<?, ?>)messages.get(0)).get("content").toString().contains("CV fictif : Java."));
    assertEquals("system", ((Map<?, ?>)messages.get(0)).get("role"));
    assertEquals("user", ((Map<?, ?>)messages.get(1)).get("role"));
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
}
