import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { waitForApi } from "./wait-for-api.mjs";

async function withServer(handler, run) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = "http://127.0.0.1:" + server.address().port;
  try {
    await run(baseUrl);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

test("accepts the identified SmartRecruit API", async () => {
  await withServer((req, res) => {
    assert.equal(req.url, "/api/health");
    res.end(JSON.stringify({ status: "UP", service: "smartrecruit-api" }));
  }, baseUrl => waitForApi({ baseUrl, timeoutMs: 1000 }));
});

test("rejects an unrelated healthy server instead of opening a broken login", async () => {
  await withServer((_, res) => res.end(JSON.stringify({ status: "UP" })), async baseUrl => {
    await assert.rejects(
      waitForApi({ baseUrl, timeoutMs: 100, intervalMs: 10 }),
      /API SmartRecruit indisponible/,
    );
  });
});

test("rejects Not Found from another application", async () => {
  await withServer((_, res) => { res.statusCode = 404; res.end("Not Found"); }, async baseUrl => {
    await assert.rejects(waitForApi({ baseUrl, timeoutMs: 100, intervalMs: 10 }), /SmartRecruitIA/);
  });
});

test("waits for backend readiness after a transient failure", async () => {
  let calls = 0;
  await withServer((_, res) => {
    calls++;
    res.statusCode = calls === 1 ? 503 : 200;
    res.end(JSON.stringify({ status: "UP", service: "smartrecruit-api" }));
  }, async baseUrl => {
    await waitForApi({ baseUrl, timeoutMs: 1000, intervalMs: 10 });
    assert.ok(calls >= 2);
  });
});
