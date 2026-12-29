// Boots the R7 Agentic Trust Mesh browser runtime + 5-second visceral interactive console.
import { MeshData } from "./mesh-data.js";

export class AssistantMount {
  static GREETING = "Welcome to R7 Agentic Trust Mesh. Ask me to audit the live Stellar Protocol 30 AgentVault (/orbit/mcp), inspect VisionPsy visual-deception benchmarks, delegate a cross-origin TLS 1.3 ML-KEM probe to pqc.r7ai.xyz (after your consent), or seal a SHA-256 Trust Receipt.";

  static DIALOGS = {
    seal_trust_receipt: {
      title: "Seal this SHA-256 Trust Receipt?",
      sentence: "We will compute and record a local, tamper-evident Web Crypto SHA-256 receipt in this browser tab. Nothing is sent to an external server.",
      confirm: "Seal receipt",
      decline: "Don't seal",
    },
  };

  static engine = null;
  static defaultReview = null;
  static defaultConsent = null;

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
          ? "Zero-key workbench is live above. For multi-agent chat, add an AI provider key in AI model settings below."
          : "Assistant connected to this page and ready to coordinate.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The chat runtime could not load, but the zero-key live workbench above remains active.";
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
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation.`);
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
      edge: "peer",
      kind: "CONSENT_ASK",
      label: info?.peerLabel || info?.origin || "external peer",
      origin: info?.origin || "external",
      detail: "Awaiting explicit visitor consent before cross-origin contact",
    });
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    MeshData.emit({
      node: "peer_delegator",
      edge: decision === "decline" ? "local" : "peer",
      kind: decision === "decline" ? "DENIED" : "APPROVED",
      label: info?.peerLabel || info?.origin || "external peer",
      origin: info?.origin || "external",
      detail: `Visitor decision: ${decision}`,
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
      Destination: `${item.origin} (local Web Crypto only)`,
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
    summary.textContent = "Technical details";
    const pre = document.createElement("pre");
    pre.textContent = content.exact;
    exact.append(summary, pre);
    dialog.append(exact);

    const actions = document.createElement("div");
    actions.className = "dialog-buttons";
    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.textContent = content.confirm;
    confirmBtn.addEventListener("click", () => dialog.close("confirm"));
    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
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

  static openPeerConsentDialog(host) {
    const clean = MeshData.normalizeHost(host) || String(host || "").trim();
    const requestUrl = `${MeshData.PEER_PROBE_API}?host=${encodeURIComponent(clean)}`;
    return new Promise((resolve) => {
      const content = {
        title: "Allow cross-origin request to pqc.r7ai.xyz?",
        sentence: "R7 Agentic Trust Mesh wants to delegate a read-only TLS 1.3 ML-KEM probe to the independent peer origin below. Private context (sly_data) is filtered deny-by-default.",
        details: {
          "Target Origin": MeshData.PEER_ORIGIN,
          "Peer Network": MeshData.PEER_NETWORK_URL,
          "HTTP Request": `GET ${requestUrl}`,
          "sly_data Allowed": "probe_host (hostname only)",
          "sly_data Blocked": "api_key, session_token, wallet_keys, private_notes",
        },
        exact: JSON.stringify({
          origin: MeshData.PEER_ORIGIN,
          method: "GET",
          url: requestUrl,
          credentials: "omit",
          allow_sly_data: ["probe_host"],
        }, null, 2),
        confirm: "Allow this peer call",
        decline: "Decline (send nothing)",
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

    btnVault?.addEventListener("click", async () => {
      setBusy(btnVault, true, "Reading /orbit/api/status…");
      const data = await MeshData.fetchVaultSnapshot();
      setBusy(btnVault, false, "1. Inspect Stellar Vault");
      showOutput("Live Stellar Protocol 30 AgentVault (r7ai.xyz/orbit/api/status)", data);
    });

    btnVision?.addEventListener("click", async () => {
      setBusy(btnVision, true, "Loading /visionpsy/data.json…");
      const data = await MeshData.inspectVisionPsyCase("");
      setBusy(btnVision, false, "2. Inspect VisionPsy Safety");
      showOutput("Live VisionPsy Benchmark (r7ai.xyz/visionpsy/data.json)", data);
    });

    btnPeer?.addEventListener("click", async () => {
      const host = hostInput?.value || "cloudflare.com";
      const clean = MeshData.normalizeHost(host);
      if (!clean) {
        showOutput("Invalid hostname", { ok: false, reason: "Enter a public DNS hostname like cloudflare.com or stellar.org." });
        return;
      }
      MeshData.emit({
        node: "peer_delegator",
        edge: "peer",
        kind: "CONSENT_ASK",
        label: `pqc.r7ai.xyz (${clean})`,
        origin: MeshData.PEER_ORIGIN,
        detail: "Waiting for visitor approval before contacting cross-origin peer",
      });
      const approved = await AssistantMount.openPeerConsentDialog(clean);
      if (!approved) {
        MeshData.emit({
          node: "peer_delegator",
          edge: "local",
          kind: "DENIED",
          label: `pqc.r7ai.xyz (${clean})`,
          origin: MeshData.PEER_ORIGIN,
          detail: "Visitor declined — 0 bytes sent to pqc.r7ai.xyz",
        });
        showOutput("Cross-Origin Call Declined", {
          status: "cancelled",
          origin: MeshData.PEER_ORIGIN,
          bytesSent: 0,
          message: "Visitor declined the consent dialog. No request left this browser.",
        });
        return;
      }
      setBusy(btnPeer, true, "Probing pqc.r7ai.xyz…");
      const data = await MeshData.probePeerOrigin(clean);
      setBusy(btnPeer, false, "3. Probe Peer (Consent Gate)");
      showOutput(`Approved Cross-Origin Probe → pqc.r7ai.xyz (${clean})`, data);
    });

    btnSeal?.addEventListener("click", async () => {
      const targetHost = MeshData.normalizeHost(hostInput?.value || "cloudflare.com") || "cloudflare.com";
      const args = {
        scope: "r7-trust-mesh-audit",
        targetHost,
        note: "Sealed via zero-key interactive workbench",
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
          detail: "Visitor declined receipt sealing",
        });
        showOutput("Receipt Sealing Declined", { status: "cancelled", message: "Nothing was sealed." });
        return;
      }
      const receipt = await MeshData.sealReceipt(args);
      showOutput("SHA-256 Trust Receipt Sealed (Local Web Crypto)", receipt);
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
      vaultVal.textContent = `${state.lastVault.suiteScore} · #${state.lastVault.ledgerSequence}`;
    }
    if (visionVal && state.lastVisionPsy?.ok) {
      visionVal.textContent = `${state.lastVisionPsy.totalCases} cases · NCC ${state.lastVisionPsy.forensics?.ncc_margin ?? "—"}`;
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
      li.textContent = "Mesh idle — click any live probe button above (zero API key needed) or start an AI chat below.";
      list.append(li);
      return;
    }
    for (const ev of MeshData.state.trace.slice(0, 12)) {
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
