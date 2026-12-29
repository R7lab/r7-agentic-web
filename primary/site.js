// Boots R7 Agentic Trust Mesh v1.1.0 browser runtime + flagship Pre-Payment Merchant Trust Check UI.
import { MeshData } from "./mesh-data.js";

export class AssistantMount {
  static GREETING = "Welcome to R7 Agentic Trust Mesh v1.1.0. Try our pre-payment merchant trust check: inspect Stellar Protocol 30 Testnet AgentVault safeguards (/orbit/mcp), review VisionPsy benchmark evidence (distinct from a live merchant scan), delegate a hostname-only TLS 1.3 ML-KEM probe via peer_delegator to pqc.r7ai.xyz (after your consent), and seal an unsigned local canonical SHA-256 receipt.";

  static DIALOGS = {
    seal_trust_receipt: {
      title: "Seal unsigned local SHA-256 receipt?",
      sentence: "This computes an unsigned, local canonical Web Crypto SHA-256 digest in this browser tab. It is NOT cryptographically signed or anchored on-chain unless explicitly submitted externally. Nothing leaves this tab; cancelling preserves prior read-only check history.",
      confirm: "Seal receipt",
      decline: "Cancel (keep history)",
    },
  };

  static engine = null;
  static defaultReview = null;
  static defaultConsent = null;
  static originalEnvelopeJson = "";

  static async start() {
    AssistantMount.bindWorkbench();
    AssistantMount.renderTrace();
    MeshData.onChange((state, event) => {
      if (event) {
        AssistantMount.pulseGraph(event);
      }
      AssistantMount.renderTrace();
      AssistantMount.renderStateCards(state);
    });

    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "Zero-key Pre-Payment Merchant Trust Check is live above. Add a provider key below to enable multi-agent chat."
          : "Assistant connected to this page and ready to coordinate.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The chat runtime could not load, but the zero-key Pre-Payment Merchant Trust Check above remains active.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Sealing cancelled. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation. Prior read-only check history is preserved.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      confirmed = await new Promise((resolve) => AssistantMount.openDialog(content, resolve));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    MeshData.emit({
      node: "peer_delegator",
      edge: "delegate",
      kind: "CONSENT_ASK",
      label: info?.peerLabel || info?.origin || "external peer",
      origin: info?.origin || "external",
      detail: "Awaiting explicit visitor consent before cross-origin contact",
    });
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    MeshData.emit({
      node: decision === "decline" ? "peer_delegator" : "pqc_radar_peer",
      edge: decision === "decline" ? "local" : "peer",
      kind: decision === "decline" ? "DENIED" : "APPROVED",
      label: info?.peerLabel || info?.origin || "external peer",
      origin: info?.origin || "external",
      detail: decision === "decline"
        ? "Visitor declined — 0 bytes sent to peer origin; prior check history preserved"
        : `Visitor decision: ${decision}`,
    });
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    const args = item.arguments || {};
    const details = {
      Action: item.action,
      Destination: `${item.origin} (local Web Crypto only — 0 outbound bytes)`,
      Assurance: "Unsigned local SHA-256 (not on-chain anchored)",
      Scope: args.scope ?? "(none)",
      "Target Host": args.targetHost ?? "(none)",
    };
    if (args.note) {
      details.Note = args.note;
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(args, null, 2)}`,
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const list = document.createElement("dl");
    for (const [label, value] of Object.entries(content.details)) {
      const term = document.createElement("dt");
      term.textContent = label;
      const desc = document.createElement("dd");
      desc.textContent = String(value);
      list.append(term, desc);
    }
    dialog.append(list);

    const exact = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Technical details & exact outbound payload";
    const pre = document.createElement("pre");
    pre.textContent = content.exact;
    exact.append(summary, pre);
    dialog.append(exact);

    const actions = document.createElement("div");
    actions.className = "dialog-buttons";
    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.dataset.decision = "approve";
    confirmBtn.textContent = content.confirm;
    confirmBtn.addEventListener("click", () => dialog.close("confirm"));
    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.dataset.decision = "decline";
    declineBtn.className = "assistant-decline";
    declineBtn.textContent = content.decline;
    declineBtn.addEventListener("click", () => dialog.close("decline"));
    actions.append(confirmBtn, declineBtn);
    dialog.append(actions);

    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }

  static openPeerConsentDialog(cleanHost) {
    const outboundData = { host: cleanHost };
    const requestUrl = `${MeshData.PEER_PROBE_API}?host=${encodeURIComponent(cleanHost)}`;
    return new Promise((resolve) => {
      const content = {
        title: "Approve cross-origin TLS probe on pqc.r7ai.xyz?",
        sentence: "peer_delegator requests permission to send ONLY the hostname below to the independent peer origin pqc.r7ai.xyz. Declining sends 0 bytes and preserves all prior read-only checks.",
        details: {
          "Destination Origin": MeshData.PEER_ORIGIN,
          "Delegated Route": "trust_coordinator → peer_delegator → pqc_radar_peer",
          "Exact Outbound Data": JSON.stringify(outboundData),
          "HTTP Request": `GET ${requestUrl} (credentials: omit)`,
          "sly_data Forwarded": "probe_host (hostname only, <=140 chars)",
          "sly_data Blocked": "api_key, session_token, wallet_keys, receipt_hash, private_notes",
        },
        exact: JSON.stringify({
          origin: MeshData.PEER_ORIGIN,
          method: "GET",
          url: requestUrl,
          outboundData,
          credentials: "omit",
          allow_sly_data: ["probe_host"],
        }, null, 2),
        confirm: "Approve peer probe",
        decline: "Decline (send 0 bytes)",
      };
      AssistantMount.openDialog(content, resolve);
    });
  }

  static bindWorkbench() {
    const btnVault = document.querySelector("#wb-vault");
    const btnVision = document.querySelector("#wb-vision");
    const btnPeer = document.querySelector("#wb-peer");
    const btnSeal = document.querySelector("#wb-seal");
    const hostInput = document.querySelector("#wb-host");
    const output = document.querySelector("#wb-output");

    const rcJson = document.querySelector("#receipt-json");
    const rcDownload = document.querySelector("#rc-download");
    const rcVerify = document.querySelector("#rc-verify");
    const rcTamper = document.querySelector("#rc-tamper");
    const rcRestore = document.querySelector("#rc-restore");
    const rcBadge = document.querySelector("#receipt-status-badge");
    const rcResult = document.querySelector("#receipt-verify-result");

    const setBusy = (btn, busy, label) => {
      if (!btn) return;
      btn.disabled = busy;
      if (label) btn.textContent = label;
    };

    const showOutput = (title, obj) => {
      if (!output) return;
      output.replaceChildren();
      const hdr = document.createElement("div");
      hdr.className = "wb-out-title";
      hdr.textContent = title;
      const pre = document.createElement("pre");
      pre.textContent = JSON.stringify(obj, null, 2);
      output.append(hdr, pre);
    };

    const setReceiptButtonsEnabled = (enabled) => {
      if (rcDownload) rcDownload.disabled = !enabled;
      if (rcVerify) rcVerify.disabled = !enabled;
      if (rcTamper) rcTamper.disabled = !enabled;
      if (rcRestore) rcRestore.disabled = !enabled || !AssistantMount.originalEnvelopeJson;
    };

    const setVerifyUI = (state, badgeText, detailText) => {
      if (rcBadge) {
        rcBadge.className = `verify-badge verify-${state}`;
        rcBadge.textContent = badgeText;
      }
      if (rcResult) {
        rcResult.className = `verify-result verify-result-${state}`;
        rcResult.textContent = detailText;
      }
    };

    const runVerification = async (notePrefix = "") => {
      const raw = rcJson?.value?.trim() || "";
      if (!raw) {
        setVerifyUI("idle", "Awaiting receipt JSON", "Seal a receipt or paste a canonical receipt envelope first.");
        return null;
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        setVerifyUI("fail", "FAIL — Invalid JSON", `JSON parse error: ${error.message}`);
        return { valid: false, reason: error.message };
      }
      const res = await MeshData.verifyReceiptEnvelope(parsed);
      const summary = `${notePrefix}${res.reason}\nExpected: ${res.expectedDigest || "—"}\nComputed: ${res.computedDigest || "—"}\nSigned: false · Anchored on-chain: false`;
      setVerifyUI(
        res.valid ? "pass" : "fail",
        res.valid ? "PASS — SHA-256 Match (Unsigned Local)" : "FAIL — Digest Mismatch (Tampered)",
        summary,
      );
      return res;
    };

    btnVault?.addEventListener("click", async () => {
      setBusy(btnVault, true, "Checking /orbit/api/status…");
      const data = await MeshData.fetchVaultSnapshot();
      setBusy(btnVault, false, "1. Check Vault Safeguards");
      showOutput("Step 1 · Live Stellar AgentVault Safeguards (Testnet Demo State)", data);
    });

    btnVision?.addEventListener("click", async () => {
      setBusy(btnVision, true, "Loading benchmark fixtures…");
      const data = await MeshData.inspectVisionPsyCase("");
      setBusy(btnVision, false, "2. Load VisionPsy Benchmark");
      showOutput("Step 2 · VisionPsy Benchmark Evidence (NOT a Live Merchant Scan)", data);
    });

    btnPeer?.addEventListener("click", async () => {
      const rawHost = hostInput?.value || "stellar.org";
      const check = MeshData.sanitizeDelegatedHost(rawHost);
      if (!check.ok) {
        MeshData.emit({
          node: "peer_delegator",
          edge: "local",
          kind: "BLOCKED",
          label: "peer_delegator",
          origin: MeshData.ORIGIN,
          detail: check.reason,
        });
        showOutput("Blocked by peer_delegator Boundary", { ok: false, bytesSent: 0, reason: check.reason });
        return;
      }
      const clean = check.host;
      MeshData.emit({
        node: "peer_delegator",
        edge: "delegate",
        kind: "CONSENT_ASK",
        label: `pqc.r7ai.xyz (${clean})`,
        origin: MeshData.PEER_ORIGIN,
        detail: `Awaiting explicit consent · outbound = {"host":"${clean}"}`,
      });
      const approved = await AssistantMount.openPeerConsentDialog(clean);
      if (!approved) {
        MeshData.emit({
          node: "peer_delegator",
          edge: "local",
          kind: "DENIED",
          label: `pqc.r7ai.xyz (${clean})`,
          origin: MeshData.PEER_ORIGIN,
          detail: "Visitor declined — 0 bytes sent to pqc.r7ai.xyz; prior history preserved",
        });
        showOutput("Cross-Origin Probe Declined (History Preserved)", {
          status: "cancelled",
          origin: MeshData.PEER_ORIGIN,
          bytesSent: 0,
          priorChecksPreserved: {
            vault: Boolean(MeshData.state.lastVault),
            visionPsy: Boolean(MeshData.state.lastVisionPsy),
          },
          message: "Visitor declined the consent dialog. Zero bytes were sent to pqc.r7ai.xyz; prior read-only checks remain intact.",
        });
        return;
      }
      setBusy(btnPeer, true, "Probing pqc.r7ai.xyz…");
      const data = await MeshData.probePeerOrigin(clean);
      setBusy(btnPeer, false, "3. Verify Merchant TLS (Consent Gate)");
      showOutput(`Step 3 · Approved Cross-Origin Probe → pqc.r7ai.xyz (${clean})`, data);
    });

    btnSeal?.addEventListener("click", async () => {
      const hostCheck = MeshData.sanitizeDelegatedHost(hostInput?.value || "stellar.org");
      const targetHost = hostCheck.ok ? hostCheck.host : String(hostInput?.value || "stellar.org").trim().slice(0, 140);
      const args = {
        scope: "pre-payment-merchant-trust-check",
        targetHost,
        note: "Unsigned local canonical SHA-256 receipt (not anchored on-chain).",
      };
      const content = AssistantMount.dialogContent({
        action: "seal_trust_receipt",
        origin: window.location.origin,
        effect: "irreversible",
        arguments: args,
      });
      const confirmed = await new Promise((resolve) => AssistantMount.openDialog(content, resolve));
      if (!confirmed) {
        MeshData.emit({
          node: "trust_coordinator",
          edge: "local",
          kind: "DENIED",
          label: "seal_trust_receipt",
          origin: window.location.origin,
          detail: "Receipt sealing cancelled — prior read-only check history preserved",
        });
        showOutput("Receipt Sealing Cancelled (History Preserved)", {
          status: "cancelled",
          priorChecksPreserved: {
            vault: Boolean(MeshData.state.lastVault),
            visionPsy: Boolean(MeshData.state.lastVisionPsy),
            peerProbe: Boolean(MeshData.state.lastPeerProbe),
          },
          message: "Receipt sealing was cancelled. Prior read-only check history remains preserved.",
        });
        return;
      }
      const receipt = await MeshData.sealReceipt(args);
      const formatted = JSON.stringify(receipt.envelope, null, 2);
      AssistantMount.originalEnvelopeJson = formatted;
      if (rcJson) rcJson.value = formatted;
      setReceiptButtonsEnabled(true);
      await runVerification("Sealed new canonical receipt. ");
      showOutput("Step 4 · Unsigned Local Canonical SHA-256 Receipt Sealed", receipt.envelope);
    });

    rcJson?.addEventListener("input", () => {
      const hasContent = Boolean(rcJson.value.trim());
      if (rcVerify) rcVerify.disabled = !hasContent;
      if (rcTamper) rcTamper.disabled = !hasContent;
      if (rcDownload) rcDownload.disabled = !hasContent;
    });

    rcVerify?.addEventListener("click", async () => {
      await runVerification();
    });

    rcTamper?.addEventListener("click", async () => {
      const raw = rcJson?.value?.trim() || "";
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        const { envelope, mutation } = MeshData.tamperReceiptEnvelope(parsed);
        rcJson.value = JSON.stringify(envelope, null, 2);
        const res = await runVerification(`Tamper test applied — ${mutation}. `);
        MeshData.emit({
          node: "trust_coordinator",
          edge: "local",
          kind: res?.valid ? "ACTION" : "TAMPER_FAIL",
          label: "verify_receipt",
          origin: MeshData.ORIGIN,
          detail: `1-byte mutation test: ${res?.valid ? "UNEXPECTED PASS" : "DETECTED (FAIL)"}`,
        });
      } catch (error) {
        setVerifyUI("fail", "FAIL — Invalid JSON", `Could not run tamper test: ${error.message}`);
      }
    });

    rcRestore?.addEventListener("click", async () => {
      if (!AssistantMount.originalEnvelopeJson || !rcJson) return;
      rcJson.value = AssistantMount.originalEnvelopeJson;
      await runVerification("Original receipt restored. ");
    });

    rcDownload?.addEventListener("click", () => {
      const raw = rcJson?.value?.trim() || "";
      if (!raw) return;
      let filename = "r7-trust-receipt.json";
      try {
        const parsed = JSON.parse(raw);
        const h = String(parsed.canonicalPayload?.targetHost || "merchant").replace(/[^a-z0-9.-]/gi, "_");
        const d = String(parsed.sha256Digest || "digest").slice(0, 8);
        filename = `r7-trust-receipt-${h}-${d}.json`;
      } catch {
        // Keep default filename.
      }
      const blob = new Blob([raw], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  static pulseGraph(event) {
    const svg = document.querySelector("#mesh-graph");
    if (!svg) return;
    svg.querySelectorAll(".is-active").forEach((el) => el.classList.remove("is-active"));
    const node = svg.querySelector(`[data-node="${event.node}"]`);
    if (node) node.classList.add("is-active");
    if (event.edge) {
      const edge = svg.querySelector(`[data-edge="${event.edge}"]`);
      if (edge) edge.classList.add("is-active");
    }
    if (event.node === "pqc_radar_peer") {
      svg.querySelector('[data-node="peer_delegator"]')?.classList.add("is-active");
      svg.querySelector('[data-edge="delegate"]')?.classList.add("is-active");
    }
    const coord = svg.querySelector('[data-node="trust_coordinator"]');
    if (coord && event.node !== "trust_coordinator") {
      coord.classList.add("is-active");
    }
  }

  static renderStateCards(state) {
    const vaultVal = document.querySelector("#kpi-vault");
    const visionVal = document.querySelector("#kpi-vision");
    const peerVal = document.querySelector("#kpi-peer");
    const receiptVal = document.querySelector("#kpi-receipt");
    if (vaultVal && state.lastVault?.ok) {
      vaultVal.textContent = `${state.lastVault.perTxCapXlm}/${state.lastVault.dailyCapXlm} XLM cap · #${state.lastVault.ledgerSequence}`;
    }
    if (visionVal && state.lastVisionPsy?.ok) {
      visionVal.textContent = `Benchmark: ${state.lastVisionPsy.totalCases} cases · NCC ${state.lastVisionPsy.forensics?.ncc_margin ?? "—"}`;
    }
    if (peerVal && state.lastPeerProbe?.ok) {
      peerVal.textContent = `${state.lastPeerProbe.selectedGroup} (${state.lastPeerProbe.host})`;
    }
    if (receiptVal) {
      receiptVal.textContent = state.receipts.length
        ? `${state.receipts.length} sealed (${state.receipts[0].receiptHash.slice(0, 8)}…)`
        : "0 sealed";
    }
  }

  static renderTrace() {
    const list = document.querySelector("#wb-trace");
    if (!list) return;
    list.replaceChildren();
    if (!MeshData.state.trace.length) {
      const li = document.createElement("li");
      li.className = "trace-empty";
      li.textContent = "Mesh idle — run Steps 1–4 above (zero API key needed) or start an AI chat below.";
      list.append(li);
      return;
    }
    for (const ev of MeshData.state.trace.slice(0, 14)) {
      const li = document.createElement("li");
      li.className = `trace-item trace-${String(ev.kind || "info").toLowerCase()}`;
      const badge = document.createElement("span");
      badge.className = "trace-badge";
      badge.textContent = ev.kind;
      const body = document.createElement("span");
      body.className = "trace-body";
      body.textContent = `${ev.time} · [${ev.origin}] ${ev.label} — ${ev.detail}`;
      li.append(badge, body);
      list.append(li);
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
