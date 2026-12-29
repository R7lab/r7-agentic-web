// Boots PQC-Radar Peer Agent runtime + zero-key live TLS 1.3 ML-KEM probe workbench.
import { PqcData } from "./pqc-data.js";

export class AssistantMount {
  static GREETING = "Welcome to PQC-Radar Peer Agent on pqc.r7ai.xyz. Ask me to probe any public hostname for TLS 1.3 ML-KEM hybrid support (e.g. cloudflare.com), compare two hosts, or seal a SHA-256 PQC audit dossier.";

  static DIALOGS = {
    export_pqc_dossier: {
      title: "Seal this unsigned local SHA-256 PQC dossier?",
      sentence: "We will compute an unsigned, local canonical SHA-256 digest in this browser tab. It is not signed or anchored on-chain unless explicitly submitted externally. Nothing leaves this tab; declining preserves prior probe history.",
      confirm: "Seal PQC dossier",
      decline: "Cancel (keep history)",
    },
  };

  static engine = null;
  static defaultReview = null;
  static defaultConsent = null;

  static async start() {
    AssistantMount.bindWorkbench();
    PqcData.onChange(AssistantMount.renderMetrics);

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
          ? "Zero-key TLS 1.3 ML-KEM prober is live above. Add an AI provider key below to enable multi-agent chat."
          : "PQC-Radar peer assistant connected and ready.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The chat runtime could not load, but the zero-key TLS probe workbench above remains live.";
      }
      console.error("PQC assistant startup failed", error);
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
    if (first) first.textContent = AssistantMount.GREETING;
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
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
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
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: {
        Action: item.action,
        Destination: `${item.origin} (local Web Crypto only)`,
        Host: args.host ?? "(none)",
        Label: args.label ?? "(none)",
      },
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

  static bindWorkbench() {
    const input = document.querySelector("#pqc-host");
    const btnProbe = document.querySelector("#pqc-probe");
    const btnCompare = document.querySelector("#pqc-compare");
    const btnSeal = document.querySelector("#pqc-seal");
    const output = document.querySelector("#pqc-output");

    const show = (title, data) => {
      if (!output) return;
      output.replaceChildren();
      const hdr = document.createElement("div");
      hdr.className = "wb-out-title";
      hdr.textContent = title;
      const pre = document.createElement("pre");
      pre.textContent = JSON.stringify(data, null, 2);
      output.append(hdr, pre);
    };

    btnProbe?.addEventListener("click", async () => {
      const host = input?.value || "cloudflare.com";
      btnProbe.disabled = true;
      btnProbe.textContent = "Probing TLS 1.3…";
      const data = await PqcData.probeHost(host);
      btnProbe.disabled = false;
      btnProbe.textContent = "Probe Host Live";
      show(`Live TLS 1.3 ML-KEM Wire Probe (${host})`, data);
    });

    btnCompare?.addEventListener("click", async () => {
      const host = input?.value || "cloudflare.com";
      btnCompare.disabled = true;
      btnCompare.textContent = "Comparing…";
      const data = await PqcData.compareHosts(host, "stellar.org");
      btnCompare.disabled = false;
      btnCompare.textContent = "Compare vs stellar.org";
      show(`PQC Comparison: ${host} vs stellar.org`, data);
    });

    btnSeal?.addEventListener("click", async () => {
      const host = PqcData.normalizeHost(input?.value || "cloudflare.com") || "cloudflare.com";
      const args = { host, label: "pqc-peer-dossier" };
      const content = AssistantMount.dialogContent({
        action: "export_pqc_dossier",
        origin: window.location.origin,
        effect: "irreversible",
        arguments: args,
      });
      const confirmed = await new Promise((resolve) => AssistantMount.openDialog(content, resolve));
      if (!confirmed) {
        show("Dossier Sealing Cancelled (History Preserved)", {
          status: "cancelled",
          priorProbePreserved: Boolean(PqcData.state.lastProbe),
          message: "Dossier sealing was cancelled. Prior read-only probe history remains intact.",
        });
        return;
      }
      const dossier = await PqcData.exportDossier(args);
      show("SHA-256 PQC Dossier Sealed (Local Web Crypto)", dossier);
    });
  }

  static renderMetrics(state) {
    const verdict = document.querySelector("#pqc-kpi-verdict");
    const group = document.querySelector("#pqc-kpi-group");
    const cert = document.querySelector("#pqc-kpi-cert");
    const dossiers = document.querySelector("#pqc-kpi-dossiers");
    const p = state.lastProbe;
    if (p?.ok) {
      if (verdict) verdict.textContent = p.verdict?.surface_verdict || "UNKNOWN";
      if (group) group.textContent = `${p.https?.selectedGroup || "classical"} (${p.https?.selectedGroupId || "n/a"})`;
      if (cert) cert.textContent = `${p.https?.leafCert?.validity_days ?? "—"}d · ${p.https?.leafCert?.pki_agility || "—"}`;
    }
    if (dossiers) {
      dossiers.textContent = state.dossiers.length
        ? `${state.dossiers.length} sealed (${state.dossiers[0].receiptHash.slice(0, 8)}…)`
        : "0 sealed";
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
