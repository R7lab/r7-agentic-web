// Shared live TLS 1.3 ML-KEM probe helpers for PQC-Radar Peer Agent (pqc.r7ai.xyz).
// Zero secrets, zero private keys, zero server writes.

export class PqcData {
  static ORIGIN = "https://pqc.r7ai.xyz";
  static PROBE_API = "https://pqc.r7ai.xyz/api/probe";
  static CALLER_NETWORK = "https://r7ai.xyz/agentic/r7_trust_mesh";

  static state = {
    lastProbe: null,
    history: [],
    dossiers: [],
  };

  static listeners = new Set();

  static onChange(fn) {
    PqcData.listeners.add(fn);
    return () => PqcData.listeners.delete(fn);
  }

  static emit() {
    for (const fn of PqcData.listeners) {
      try {
        fn(PqcData.state);
      } catch {
        // Keep UI resilient.
      }
    }
  }

  static normalizeHost(raw) {
    let text = String(raw || "").trim();
    if (!text) return null;
    try {
      if (/^https?:\/\//i.test(text)) {
        text = new URL(text).hostname;
      }
    } catch {
      // Fall through.
    }
    text = text.replace(/\/.*$/, "").replace(/:\d+$/, "").toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(text) || !text.includes(".")) {
      return null;
    }
    return text;
  }

  static async probeHost(rawHost) {
    const host = PqcData.normalizeHost(rawHost);
    if (!host) {
      return {
        ok: false,
        reason: "Enter a valid public DNS hostname such as cloudflare.com or stellar.org.",
      };
    }
    const url = `${PqcData.PROBE_API}?host=${encodeURIComponent(host)}`;
    try {
      const res = await fetch(url, {
        method: "GET",
        credentials: "omit",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        return {
          ok: false,
          host,
          status: res.status,
          outcome: "unconfirmed",
          reason: `pqc.r7ai.xyz/api/probe returned HTTP ${res.status} for ${host}; remote probe outcome is unconfirmed.`,
        };
      }
      const data = await res.json();
      const summary = {
        ok: true,
        host: data.host || host,
        probedAt: data.probed_at,
        cached: Boolean(data.cached),
        verdict: data.verdict || {},
        https: {
          protocol: data.https?.protocol || null,
          cipher: data.https?.cipher || null,
          posture: data.https?.posture || null,
          selectedGroup: data.https?.raw_pqc_probe?.selected_group || null,
          selectedGroupId: data.https?.raw_pqc_probe?.selected_group_id || null,
          helloRetryRequest: Boolean(data.https?.raw_pqc_probe?.is_hello_retry_request),
          supportsPqcHybrid: Boolean(data.https?.server_supports_pqc_hybrid),
          pqGroups: data.https?.pq_groups || {},
          leafCert: data.https?.leaf_cert || null,
        },
        ssh: {
          reachable: Boolean(data.ssh?.reachable),
          error: data.ssh?.error || null,
        },
        source: url,
      };
      PqcData.state.lastProbe = summary;
      PqcData.state.history.unshift(summary);
      if (PqcData.state.history.length > 10) PqcData.state.history.length = 10;
      PqcData.emit();
      return summary;
    } catch (error) {
      return {
        ok: false,
        host,
        reason: `Live probe failed for ${host}: ${error.message}`,
      };
    }
  }

  static async compareHosts(hostA, hostB) {
    const [a, b] = await Promise.all([
      PqcData.probeHost(hostA),
      PqcData.probeHost(hostB),
    ]);
    return {
      ok: Boolean(a.ok || b.ok),
      comparedAt: new Date().toISOString(),
      hostA: a,
      hostB: b,
      delta: {
        aPqcReady: Boolean(a.https?.supportsPqcHybrid),
        bPqcReady: Boolean(b.https?.supportsPqcHybrid),
      },
    };
  }

  static async sha256Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  static canonicalize(value) {
    if (value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map((item) => PqcData.canonicalize(item));
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = PqcData.canonicalize(value[key]);
    }
    return sorted;
  }

  static async exportDossier({ host, label }) {
    const cleanHost = PqcData.normalizeHost(host) || String(host || "unspecified").trim().slice(0, 140);
    const cleanLabel = String(label || "pqc-dossier").trim().slice(0, 120);
    const sealedAt = new Date().toISOString();
    const matched = PqcData.state.history.find((item) => item.host === cleanHost) || PqcData.state.lastProbe;
    const payload = PqcData.canonicalize({
      host: cleanHost,
      label: cleanLabel,
      origin: PqcData.ORIGIN,
      probe: matched || { note: "No cached live probe in this session yet." },
      schema: "pqc-radar-dossier/v1",
      sealedAt,
    });
    const receiptHash = await PqcData.sha256Hex(JSON.stringify(payload));
    const dossier = {
      status: "succeeded",
      receiptHash,
      algorithm: "SHA-256",
      canonicalization: "recursive-sorted-keys-compact-utf8-json",
      signed: false,
      anchoredOnChain: false,
      integrityNote: "Unsigned local Web Crypto SHA-256 digest; not signed or anchored on-chain unless explicitly submitted externally.",
      sealedAt,
      host: cleanHost,
      label: cleanLabel,
      payload,
      sly_data: {
        receipt_hash: receiptHash,
      },
    };
    PqcData.state.dossiers.unshift(dossier);
    PqcData.emit();
    return dossier;
  }
}
