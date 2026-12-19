// Docker Compose is always scoped to a separate project. No PFA env file is read.
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../", import.meta.url));
const [command, revision] = process.argv.slice(2);
if (!["check", "up", "deploy", "down", "status", "monitor"].includes(command) ||
    (command === "deploy" && !/^[0-9a-f]{40}$/.test(revision ?? ""))) {
  console.error("Usage: node devops/stage.mjs check | up | deploy <full-git-sha> | status | monitor | down");
  process.exit(2);
}
const disposable = command === "check";
const registry = command === "deploy";
const project = disposable ? "smartrecruitia-ci-" + randomBytes(6).toString("hex") : "smartrecruitia-devops";
const dir = join(root, ".smartrecruit", "devops");
const file = join(dir, "sandbox.json");
const webPort = disposable ? "15175" : "15174";
const mailPort = disposable ? "18027" : "18026";
const url = "http://127.0.0.1:" + webPort;
const mail = "http://127.0.0.1:" + mailPort;
const secrets = () => ({
  STAGE_DB_PASSWORD: randomBytes(32).toString("hex"),
  STAGE_JWT_SECRET: randomBytes(64).toString("base64"),
});
function settings() {
  if (disposable) return secrets();
  if (!existsSync(file)) {
    if (command === "down" || command === "status" || command === "monitor") return secrets();
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(file, JSON.stringify(secrets()), { flag: "wx", mode: 0o600 });
  }
  const { STAGE_DB_PASSWORD, STAGE_JWT_SECRET } = JSON.parse(readFileSync(file, "utf8"));
  return { STAGE_DB_PASSWORD, STAGE_JWT_SECRET };
}
const env = {
  ...process.env, ...settings(),
  COMPOSE_DISABLE_ENV_FILE: "1",
  IMAGE_PREFIX: registry ? "ghcr.io/zakariaeshabi/smartrecruitia" : "smartrecruitia",
  IMAGE_TAG: registry ? "sha-" + revision : disposable ? "check" : "devops",
  STAGE_WEB_PORT: webPort, STAGE_MAIL_PORT: mailPort,
};

function run(bin, args, options = {}) {
  const result = spawnSync(bin, args, { cwd: root, stdio: "inherit", env, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(bin + " failed (" + result.status + ")");
}
function compose(...args) {
  run("docker", ["compose", "-p", project, "-f", "compose.devops.yml", "-f", "devops/monitoring/compose.yml", ...args]);
}
async function json(endpoint, opts = {}) {
  // Child processes and Compose restarts can outlive an idle HTTP connection.
  const response = await fetch(endpoint, {
    signal: AbortSignal.timeout(20000), ...opts,
    headers: { ...opts.headers, Connection: "close" },
  });
  assert.equal(response.status, 200, endpoint + " returned HTTP " + response.status);
  return response.json();
}
async function ready() {
  const health = await json(url + "/api/health");
  assert.equal(health.service, "smartrecruit-api");
  assert.equal(health.status, "UP");
  const page = await fetch(url + "/login", { signal: AbortSignal.timeout(15000), headers: { Connection: "close" } });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="root"/);
  await json(mail + "/api/v1/messages");
  console.log("SmartRecruit IA OK", url, "Mailpit", mail);
}
async function test() {
  const frontend = join(root, "frontend");
  run(process.execPath, ["node_modules/@playwright/test/cli.js", "test"], {
    cwd: frontend,
    env: { ...process.env, PW_BASE_URL: url, SMARTRECRUIT_MAILPIT_URL: mail },
  });
  // Establish a real session against the test mailbox before restarting the API.
  console.log("Checking persistence with an isolated test account…");
  const email = "restart-" + randomBytes(5).toString("hex") + "@smartrecruit.test";
  function post(path, data) {
    return json(url + "/api/auth/" + path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
  }
  await post("register", { fullName: "Test persistance", email, role: "CANDIDATE",
    password: "Qa!" + randomBytes(18).toString("hex") });
  let message;
  for (let i = 0; i < 20 && !message; i++) {
    const inbox = await json(mail + "/api/v1/messages");
    message = inbox.messages.find(m => m.To.some(t => t.Address === email));
    if (!message) await wait(500);
  }
  assert.ok(message, "Missing local confirmation email");
  const content = await json(mail + "/api/v1/message/" + message.ID);
  const code = content.Text.match(/\b\d{6}\b/)?.[0];
  assert.ok(code, "Missing OTP");
  const { token } = await post("verify", { email, code });
  assert.ok(token, "Missing test session");
  compose("stop", "web", "api", "db");
  compose("up", "--no-build", "-d", "--wait", "--wait-timeout", "240");
  await ready();
  const profile = await json(url + "/api/me", { headers: { Authorization: "Bearer " + token } });
  assert.equal(profile.email, email);
  console.log("PASS: user and session retained after PostgreSQL, API and web restart.");
}
try {
  if (command === "down") compose("--profile", "monitoring", "down");
  else if (command === "monitor") {
    await ready();
    compose("--profile", "monitoring", "up", "-d", "--wait", "grafana");
    const endpoint = "http://127.0.0.1:13000";
    let online = false;
    for (let i = 0; i < 45 && !online; i++) {
      await wait(2000);
      try {
        const probes = await json("http://127.0.0.1:19090/api/v1/query?query=probe_success");
        const panel = await json(endpoint + "/api/dashboards/uid/smartrecruit");
        const ok = new Set(probes.data.result.filter(r => r.value[1] === "1").map(r => r.metric.service));
        online = !!panel.dashboard && ok.has("Web") && ok.has("API");
      } catch { /* Grafana and Prometheus initialize independently. */ }
    }
    assert.ok(online, "Check Grafana and Prometheus logs or inspect localhost:19090/targets");
    console.log("Grafana OK", endpoint + "/d/smartrecruit");
  }
  else if (command === "status") {
    compose("ps");
    await ready();
  } else {
    if (registry) compose("pull", "api", "web");
    else compose("build", "api", "web");
    compose("up", "--no-build", "-d", "--wait", "--wait-timeout", "240");
    await ready();
    if (disposable) await test();
  }
} catch (e) {
  console.error(e.message, e.cause?.code ?? "");
  compose("ps", "-a");
  process.exitCode = 1;
} finally {
  if (disposable) compose("down", "--volumes", "--remove-orphans");
}
