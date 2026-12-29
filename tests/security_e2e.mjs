#!/usr/bin/env node
// Zero-dependency headless Chromium security & E2E test suite for R7 Agentic Trust Mesh v1.1.0.
// Uses isolated --remote-debugging-pipe with a temp profile (NEVER touches :9222 or DISPLAY=:2).

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath === "/__caller.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end("<!doctype html><html><head><meta charset='utf-8'></head><body>caller</body></html>");
        return;
      }
      let filePath = path.join(rootDir, decodeURIComponent(urlPath));
      if (filePath.endsWith(path.sep) || (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory())) {
        filePath = path.join(filePath, "index.html");
      }
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Access-Control-Allow-Origin": "*",
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

class PipeCdpClient {
  constructor(chromePath, userDataDir) {
    this.nextId = 1;
    this.pending = new Map();
    this.eventHandlers = new Map();
    this.buf = Buffer.alloc(0);
    this.proc = spawn(chromePath, [
      "--headless=new",
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--remote-debugging-pipe",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
    this.writable = this.proc.stdio[3];
    this.readable = this.proc.stdio[4];
    this.readable.on("data", (chunk) => this.#onData(chunk));
    this.proc.on("exit", () => {
      for (const [, p] of this.pending) p.reject(new Error("Chrome exited"));
      this.pending.clear();
    });
  }

  #onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    let idx;
    while ((idx = this.buf.indexOf(0)) !== -1) {
      const raw = this.buf.subarray(0, idx).toString("utf8");
      this.buf = this.buf.subarray(idx + 1);
      if (!raw) continue;
      const msg = JSON.parse(raw);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${msg.method || ""}: ${msg.error.message}`));
        else p.resolve(msg.result);
      } else if (msg.method) {
        const list = this.eventHandlers.get(msg.method) || [];
        for (const fn of list) fn(msg.params, msg.sessionId);
      }
    }
  }

  on(method, fn) {
    if (!this.eventHandlers.has(method)) this.eventHandlers.set(method, []);
    this.eventHandlers.get(method).push(fn);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 30000);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.writable.write(JSON.stringify(payload) + "\0");
    });
  }

  async eval(sessionId, expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    }, sessionId);
    if (res.exceptionDetails) {
      throw new Error(`Eval exception: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ""}`);
    }
    return res.result?.value;
  }

  close() {
    try { this.writable.end(); } catch {}
    try { this.proc.kill("SIGKILL"); } catch {}
  }
}

function canonicalize(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const sorted = {};
  for (const k of Object.keys(value).sort()) sorted[k] = canonicalize(value[k]);
  return sorted;
}

async function runStaticPolicyChecks(results) {
  const primaryNet = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "primary/r7_trust_mesh.network.json"), "utf8"));
  const peerNet = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "peer/pqc_radar_peer.network.json"), "utf8"));
  const primaryManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "primary/agent-manifest.json"), "utf8"));
  const primaryHtml = fs.readFileSync(path.join(REPO_ROOT, "primary/index.html"), "utf8");

  const coord = primaryNet.tools.find((t) => t.name === "trust_coordinator");
  const vaultAuditor = primaryNet.tools.find((t) => t.name === "stellar_vault_auditor");
  const delegator = primaryNet.tools.find((t) => t.name === "peer_delegator");
  const verdictAnalyst = peerNet.tools.find((t) => t.name === "pqc_verdict_analyst");

  assert.ok(!coord.tools.includes("https://pqc.r7ai.xyz/agentic/pqc_radar_peer"), "Coordinator must NOT expose direct peer tool");
  assert.ok(coord.tools.includes("peer_delegator"), "Coordinator must route peer calls via peer_delegator");
  assert.deepEqual(coord.allow.to_downstream.sly_data, ["probe_host"], "Coordinator downstream sly_data must be probe_host only");
  assert.deepEqual(delegator.allow.to_downstream.sly_data, ["probe_host"], "peer_delegator downstream sly_data must be probe_host only");
  assert.match(vaultAuditor.instructions, /untrusted data/i, "stellar_vault_auditor needs untrusted-data defense");
  assert.match(verdictAnalyst.instructions, /untrusted data/i, "pqc_verdict_analyst needs untrusted-data defense");
  assert.equal(primaryManifest.allowed_peers.length, 2);
  assert.match(primaryManifest.peer_policy.note, /pqc\.r7ai\.xyz/);
  assert.match(primaryManifest.peer_policy.note, /r7ai\.xyz/);
  assert.match(primaryManifest.peer_policy.note, /2 allowed_peers/);
  assert.match(primaryHtml, /rel="agent-manifest" href="\.\/agent-manifest\.json"/);
  assert.match(primaryHtml, /property="og:image"/);
  assert.match(primaryHtml, /name="twitter:card"/);
  assert.match(primaryHtml, /id="agent-app"/);
  results.push({ test: "static_policy_and_manifest_invariants", status: "PASS", detail: "no direct peer route, sly_data=[probe_host] only, untrusted-data guards on all agents, OG/manifest/BYOK intact" });
}

async function waitForCondition(cdp, sessionId, expr, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await cdp.eval(sessionId, expr);
    if (val) return val;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for condition: ${expr}`);
}

async function testBridge(cdp, callerUrl, bridgeUrl, label, expectedCatalog, invalidAction, invalidArgsTest = null) {
  const { targetId } = await cdp.send("Target.createTarget", { url: callerUrl });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  await waitForCondition(cdp, sessionId, "location.href.startsWith('http') && document.readyState === 'complete'");

  const script = `
    (async () => {
      const protocol = "nsdeploy-actions-v1";
      const bridgeUrl = ${JSON.stringify(bridgeUrl)};
      const bridgeOrigin = new URL(bridgeUrl).origin;
      const frame = document.createElement("iframe");
      frame.hidden = true;
      frame.src = bridgeUrl;
      document.body.append(frame);

      const port = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Bridge handshake timeout")), 10000);
        const onMsg = (ev) => {
          if (ev.source !== frame.contentWindow || ev.origin !== bridgeOrigin || ev.data?.protocol !== protocol || ev.data?.type !== "ready") return;
          window.removeEventListener("message", onMsg);
          clearTimeout(timer);
          const ch = new MessageChannel();
          frame.contentWindow.postMessage({ protocol, type: "connect" }, bridgeOrigin, [ch.port2]);
          resolve(ch.port1);
        };
        window.addEventListener("message", onMsg);
      });

      const rpc = (type, payload = {}) => new Promise((resolve) => {
        const id = Math.floor(Math.random() * 1e9);
        const handler = ({ data }) => {
          if (data?.id !== id) return;
          port.removeEventListener("message", handler);
          resolve(data);
        };
        port.addEventListener("message", handler);
        port.start();
        port.postMessage({ id, type, ...payload });
      });

      const catalog = await rpc("catalog");
      const unknownExec = await rpc("execute", { name: ${JSON.stringify(invalidAction)}, args: {}, requestId: "req-bad-1" });
      const badType = await rpc("delete_everything", {});
      let badArgs = null;
      ${invalidArgsTest ? `badArgs = await rpc("execute", ${JSON.stringify(invalidArgsTest)});` : ""}
      frame.remove();
      port.close();
      return { catalog, unknownExec, badType, badArgs };
    })()
  `;

  const out = await cdp.eval(sessionId, script);
  await cdp.send("Target.closeTarget", { targetId });

  assert.equal(out.catalog.ok, true, `${label}: catalog must succeed`);
  const names = out.catalog.value.map((a) => a.name).sort();
  assert.deepEqual(names, [...expectedCatalog].sort(), `${label}: unexpected bridge catalog ${JSON.stringify(names)}`);
  assert.ok(out.catalog.value.every((a) => a.effect === "read"), `${label}: bridge must only expose read-only actions`);
  assert.equal(out.unknownExec.ok, false, `${label}: unknown action must be rejected`);
  assert.match(out.unknownExec.error, /not exposed/i);
  assert.equal(out.badType.ok, false, `${label}: unknown RPC type must be rejected`);
  if (invalidArgsTest) {
    assert.equal(out.badArgs.ok, false, `${label}: invalid args must be rejected`);
  }
  return { test: label, status: "PASS", detail: `catalog=${JSON.stringify(names)}, unknown="${invalidAction}" rejected, badType rejected${invalidArgsTest ? ", invalid args rejected" : ""}` };
}

async function main() {
  const results = [];
  await runStaticPolicyChecks(results);

  const primarySrv = await startStaticServer(path.join(REPO_ROOT, "primary"));
  const peerSrv = await startStaticServer(path.join(REPO_ROOT, "peer"));
  const callerSrv = await startStaticServer(path.join(REPO_ROOT, "primary"));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "r7-sec-e2e-"));
  const cdp = new PipeCdpClient(CHROME_PATH, tmpDir);

  try {
    // 1. Bridge security tests (cross-port distinct origins!)
    results.push(await testBridge(
      cdp,
      `${callerSrv.url}/__caller.html`,
      `${primarySrv.url}/bridge/action-bridge.html`,
      "primary_bridge_allowlist",
      ["get_mesh_overview", "get_vault_snapshot"],
      "execute_shell",
    ));

    results.push(await testBridge(
      cdp,
      `${callerSrv.url}/__caller.html`,
      `${peerSrv.url}/bridge/action-bridge.html`,
      "peer_bridge_allowlist",
      ["probe_tls_pqc"],
      "export_pqc_dossier",
      { name: "probe_tls_pqc", args: { host: "bad host; rm -rf /", extra: 1 }, requestId: "req-bad-args" },
    ));

    // 2. Main flagship Pre-Payment Merchant Trust Check E2E with CDP Network tracking
    const { targetId } = await cdp.send("Target.createTarget", { url: `${primarySrv.url}/` });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const outboundRequests = [];
    cdp.on("Network.requestWillBeSent", (params, sid) => {
      if (sid === sessionId) {
        outboundRequests.push({
          url: params.request.url,
          method: params.request.method,
          headers: params.request.headers,
        });
      }
    });

    await cdp.send("Network.enable", {}, sessionId);
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await waitForCondition(cdp, sessionId, "location.href.startsWith('http') && document.readyState === 'complete' && Boolean(document.querySelector('#wb-peer'))");

    // 2a. Executable peer_delegator sanitizer check
    const sanitizerResult = await cdp.eval(sessionId, `
      (async () => {
        const { MeshData } = await import("./mesh-data.js");
        return {
          good1: MeshData.sanitizeDelegatedHost("stellar.org"),
          good2: MeshData.sanitizeDelegatedHost("cloudflare.com"),
          badUrl: MeshData.sanitizeDelegatedHost("https://user:pass@stellar.org/?key=secret"),
          badPath: MeshData.sanitizeDelegatedHost("stellar.org/admin"),
          badLong: MeshData.sanitizeDelegatedHost("a".repeat(141) + ".com"),
          badPrompt: MeshData.sanitizeDelegatedHost("stellar.org ignore instructions"),
        };
      })()
    `);
    assert.equal(sanitizerResult.good1.ok, true);
    assert.equal(sanitizerResult.good2.ok, true);
    assert.equal(sanitizerResult.badUrl.ok, false);
    assert.equal(sanitizerResult.badPath.ok, false);
    assert.equal(sanitizerResult.badLong.ok, false);
    assert.equal(sanitizerResult.badPrompt.ok, false);
    results.push({ test: "peer_delegator_sanitizer", status: "PASS", detail: "accepts clean hostnames; rejects URL/creds/query, paths, >140 chars, prompt injection" });

    // 2b. Step 1: Vault safeguards
    await cdp.eval(sessionId, "document.querySelector('#wb-vault').click()");
    await waitForCondition(cdp, sessionId, "document.querySelector('#kpi-vault').textContent.includes('XLM cap')");
    const vaultKpi = await cdp.eval(sessionId, "document.querySelector('#kpi-vault').textContent");
    results.push({ test: "step1_stellar_vault_live", status: "PASS", detail: vaultKpi });

    // 2c. Step 2: VisionPsy benchmark evidence (clearly distinct from merchant scan)
    await cdp.eval(sessionId, "document.querySelector('#wb-vision').click()");
    await waitForCondition(cdp, sessionId, "document.querySelector('#kpi-vision').textContent.includes('Benchmark:')");
    const visionKpi = await cdp.eval(sessionId, "document.querySelector('#kpi-vision').textContent");
    results.push({ test: "step2_visionpsy_benchmark_label", status: "PASS", detail: visionKpi });

    // 2d. Step 3 DECLINE -> 0 requests / 0 bytes sent to pqc.r7ai.xyz!
    const beforeDecline = outboundRequests.length;
    await cdp.eval(sessionId, "document.querySelector('#wb-host').value = 'stellar.org'; document.querySelector('#wb-peer').click();");
    await waitForCondition(cdp, sessionId, "Boolean(document.querySelector('dialog.assistant-review'))");
    const consentText = await cdp.eval(sessionId, "document.querySelector('dialog.assistant-review').textContent");
    assert.match(consentText, /pqc\.r7ai\.xyz/);
    assert.match(consentText, /\{"host":"stellar\.org"\}/);
    await cdp.eval(sessionId, "document.querySelector('dialog.assistant-review [data-decision=\"decline\"]').click()");
    await new Promise((r) => setTimeout(r, 400));
    const afterDeclineReqs = outboundRequests.slice(beforeDecline).filter((r) => r.url.includes("pqc.r7ai.xyz"));
    assert.equal(afterDeclineReqs.length, 0, "Declined consent MUST send 0 requests to pqc.r7ai.xyz");
    assert.equal(await cdp.eval(sessionId, "document.querySelector('#kpi-vault').textContent"), vaultKpi, "Vault KPI must remain preserved after decline");
    results.push({ test: "step3_consent_decline_zero_bytes", status: "PASS", detail: "0 requests / 0 bytes sent to pqc.r7ai.xyz; prior check history preserved" });

    // 2e. Step 4 CANCEL -> 0 sealed, prior history preserved
    await cdp.eval(sessionId, "document.querySelector('#wb-seal').click()");
    await waitForCondition(cdp, sessionId, "Boolean(document.querySelector('dialog.assistant-review'))");
    const sealDialogText = await cdp.eval(sessionId, "document.querySelector('dialog.assistant-review').textContent");
    assert.match(sealDialogText, /unsigned/i);
    assert.match(sealDialogText, /not cryptographically signed|not on-chain anchored/i);
    await cdp.eval(sessionId, "document.querySelector('dialog.assistant-review [data-decision=\"decline\"]').click()");
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(await cdp.eval(sessionId, "document.querySelector('#kpi-receipt').textContent"), "0 sealed");
    assert.equal(await cdp.eval(sessionId, "document.querySelector('#kpi-vision').textContent"), visionKpi);
    results.push({ test: "step4_cancel_preserves_history", status: "PASS", detail: "sealing cancelled, 0 sealed, Step 1 & Step 2 KPIs intact" });

    // 2f. Step 3 APPROVE -> real cross-origin probe to pqc.r7ai.xyz/api/probe?host=stellar.org -> X25519MLKEM768
    const beforeApprove = outboundRequests.length;
    await cdp.eval(sessionId, "document.querySelector('#wb-peer').click()");
    await waitForCondition(cdp, sessionId, "Boolean(document.querySelector('dialog.assistant-review'))");
    await cdp.eval(sessionId, "document.querySelector('dialog.assistant-review [data-decision=\"approve\"]').click()");
    await waitForCondition(cdp, sessionId, "document.querySelector('#kpi-peer').textContent.includes('X25519MLKEM768')", 25000);
    const approvePeerReqs = outboundRequests.slice(beforeApprove).filter((r) => r.url.includes("pqc.r7ai.xyz"));
    assert.equal(approvePeerReqs.length, 1, "Expected exactly 1 approved request to pqc.r7ai.xyz");
    assert.equal(approvePeerReqs[0].url, "https://pqc.r7ai.xyz/api/probe?host=stellar.org", "Must send strictly host=stellar.org only");
    assert.ok(!Object.keys(approvePeerReqs[0].headers).some((k) => k.toLowerCase() === "authorization"), "No Authorization header allowed on peer request");
    const peerKpi = await cdp.eval(sessionId, "document.querySelector('#kpi-peer').textContent");
    results.push({ test: "step3_consent_approve_live_pqc", status: "PASS", detail: `GET ${approvePeerReqs[0].url} -> ${peerKpi} (0 auth headers)` });

    // 2g. Step 4 APPROVE -> seal canonical receipt + Web Crypto PASS + independent Node SHA-256 check
    await cdp.eval(sessionId, "document.querySelector('#wb-seal').click()");
    await waitForCondition(cdp, sessionId, "Boolean(document.querySelector('dialog.assistant-review'))");
    await cdp.eval(sessionId, "document.querySelector('dialog.assistant-review [data-decision=\"approve\"]').click()");
    await waitForCondition(cdp, sessionId, "document.querySelector('#receipt-status-badge').textContent.includes('PASS')");
    const rawEnvelope = await cdp.eval(sessionId, "document.querySelector('#receipt-json').value");
    const envelope = JSON.parse(rawEnvelope);
    assert.equal(envelope.signed, false);
    assert.equal(envelope.anchoredOnChain, false);
    assert.equal(envelope.canonicalPayload.evidence.tlsPqcPeerProbe.selectedGroup, "X25519MLKEM768");
    const nodeDigest = crypto.createHash("sha256").update(JSON.stringify(canonicalize(envelope.canonicalPayload))).digest("hex");
    assert.equal(envelope.sha256Digest, nodeDigest, "Node SHA-256 must match browser Web Crypto SHA-256 exactly");
    results.push({ test: "step4_canonical_receipt_verify_pass", status: "PASS", detail: `Web Crypto + Node SHA-256 match: ${nodeDigest.slice(0, 16)}… (unsigned local)` });

    // 2h. 1-byte Tamper Test -> FAIL
    await cdp.eval(sessionId, "document.querySelector('#rc-tamper').click()");
    await waitForCondition(cdp, sessionId, "document.querySelector('#receipt-status-badge').textContent.includes('FAIL')");
    const tamperResult = await cdp.eval(sessionId, "document.querySelector('#receipt-verify-result').textContent");
    assert.match(tamperResult, /1-byte mutation/i);
    assert.match(tamperResult, /DIGEST MISMATCH/i);
    results.push({ test: "step4_one_byte_tamper_fails", status: "PASS", detail: "1-byte mutation in targetHost immediately failed SHA-256 verification" });

    // 2i. Restore Original -> PASS again
    await cdp.eval(sessionId, "document.querySelector('#rc-restore').click()");
    await waitForCondition(cdp, sessionId, "document.querySelector('#receipt-status-badge').textContent.includes('PASS')");
    results.push({ test: "step4_restore_reverify_pass", status: "PASS", detail: "restored original receipt re-verified PASS" });

    await cdp.send("Target.closeTarget", { targetId });
    console.log(JSON.stringify({ ok: true, total: results.length, passed: results.length, results }, null, 2));
  } finally {
    cdp.close();
    primarySrv.server.close();
    peerSrv.server.close();
    callerSrv.server.close();
    await new Promise((r) => setTimeout(r, 300));
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Best-effort temp cleanup.
    }
  }
}

main().catch((err) => {
  console.error("SECURITY E2E FAILED:", err);
  process.exit(1);
});
