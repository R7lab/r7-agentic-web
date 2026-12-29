// Shared read-only data fetchers, strict peer-delegation sanitizer,
// and canonical Web Crypto SHA-256 receipt sealer/verifier for R7 Agentic Trust Mesh.
// Zero secrets, zero private keys, zero server writes.

export class MeshData {
  static ORIGIN = "https://r7ai.xyz";
  static PEER_ORIGIN = "https://pqc.r7ai.xyz";
  static PEER_NETWORK_URL = "https://pqc.r7ai.xyz/agentic/pqc_radar_peer";
  static PEER_PROBE_API = "https://pqc.r7ai.xyz/api/probe";
  static ORBIT_STATUS_API = "https://r7ai.xyz/orbit/api/status";
  static ORBIT_MCP_URL = "https://r7ai.xyz/orbit/mcp";
  static VISIONPSY_DATA_URL = "https://r7ai.xyz/visionpsy/data.json";
  static MAX_DELEGATION_CHARS = 140;

  static state = {
    lastVault: null,
    lastVisionPsy: null,
    lastVisionPsyRaw: null,
    lastPeerProbe: null,
    lastReceipt: null,
    receipts: [],
    trace: [],
  };

  static listeners = new Set();

  static onChange(fn) {
    MeshData.listeners.add(fn);
    return () => MeshData.listeners.delete(fn);
  }

  static emit(event = null) {
    if (event) {
      MeshData.state.trace.unshift({
        time: new Date().toISOString().slice(11, 19) + "Z",
        ...event,
      });
      if (MeshData.state.trace.length > 50) {
        MeshData.state.trace.length = 50;
      }
    }
    for (const fn of MeshData.listeners) {
      try {
        fn(MeshData.state, event);
      } catch {
        // Keep UI resilient.
      }
    }
  }

  // Strictly enforces the peer_delegator privacy boundary:
  // hostname-only, <= 140 chars, no URLs/paths/queries/credentials/keys.
  static sanitizeDelegatedHost(raw) {
    const text = String(raw ?? "").trim().toLowerCase();
    if (!text) {
      return { ok: false, reason: "Enter a public DNS hostname such as stellar.org or cloudflare.com." };
    }
    if (text.length > MeshData.MAX_DELEGATION_CHARS) {
      return { ok: false, reason: `Rejected by peer_delegator boundary: input exceeds ${MeshData.MAX_DELEGATION_CHARS} chars.` };
    }
    if (/[:/?#@\s\\]/.test(text)) {
      return { ok: false, reason: "Rejected by peer_delegator boundary: hostname only (no scheme, path, query string, port, credentials, or whitespace)." };
    }
    if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(text) || !text.includes(".") || text.includes("..")) {
      return { ok: false, reason: "Invalid public DNS hostname. Example: stellar.org or cloudflare.com." };
    }
    const labels = text.split(".");
    if (labels.some((l) => !l || l.length > 63 || l.startsWith("-") || l.endsWith("-"))) {
      return { ok: false, reason: "Invalid DNS label in hostname." };
    }
    return { ok: true, host: text };
  }

  static normalizeHost(raw) {
    const check = MeshData.sanitizeDelegatedHost(raw);
    return check.ok ? check.host : null;
  }

  static canonicalize(value) {
    if (value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map((item) => MeshData.canonicalize(item));
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = MeshData.canonicalize(value[key]);
    }
    return sorted;
  }

  static canonicalStringify(value) {
    return JSON.stringify(MeshData.canonicalize(value));
  }

  static getOverview() {
    const overview = {
      ok: true,
      mesh: "R7 Agentic Trust Mesh",
      version: "1.1.0",
      network: "r7_trust_mesh",
      frontAgent: "trust_coordinator",
      primaryOrigin: MeshData.ORIGIN,
      siteUrl: "https://r7ai.xyz/agentic/",
      manifestUrl: "https://r7ai.xyz/agentic/agent-manifest.json",
      networkUrl: "https://r7ai.xyz/agentic/r7_trust_mesh.network.json",
      mcpEndpoint: MeshData.ORBIT_MCP_URL,
      mcpTools: [
        "orbit_vault_status",
        "orbit_can_spend",
        "orbit_pq_benchmark",
        "orbit_recent_attacks",
      ],
      internalAgents: [
        "trust_coordinator",
        "stellar_vault_auditor",
        "visionpsy_safety_agent",
        "peer_delegator",
      ],
      directCoordinatorPeerTool: false,
      linkedPeers: [
        {
          name: "pqc_radar_peer",
          origin: MeshData.PEER_ORIGIN,
          url: MeshData.PEER_NETWORK_URL,
          delegatedOnlyVia: "peer_delegator",
          maxDelegationChars: MeshData.MAX_DELEGATION_CHARS,
          requiresVisitorConsent: true,
          slyDataAllowedOut: ["probe_host"],
          slyDataAllowedIn: ["receipt_hash"],
        },
      ],
      receiptAssurance: {
        algorithm: "SHA-256",
        signed: false,
        anchoredOnChain: false,
        note: "Unsigned local Web Crypto digest; not anchored on-chain unless explicitly submitted externally.",
      },
      localEvidence: {
        vaultCached: Boolean(MeshData.state.lastVault),
        visionPsyCached: Boolean(MeshData.state.lastVisionPsy),
        peerProbeCached: Boolean(MeshData.state.lastPeerProbe),
        receiptsSealed: MeshData.state.receipts.length,
      },
    };
    MeshData.emit({
      node: "trust_coordinator",
      edge: "local",
      kind: "ACTION",
      label: "get_mesh_overview",
      origin: MeshData.ORIGIN,
      detail: "v1.1.0 · 4 agents · peer routed solely via peer_delegator",
    });
    return overview;
  }

  static async fetchVaultSnapshot() {
    try {
      const res = await fetch(MeshData.ORBIT_STATUS_API, {
        method: "GET",
        credentials: "omit",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          outcome: "unconfirmed",
          reason: `Orbit status endpoint returned HTTP ${res.status}.`,
        };
      }
      const data = await res.json();
      const snapshot = {
        ok: true,
        evidenceType: "live_testnet_telemetry",
        environmentLabel: "Stellar Protocol 30 Testnet demo state (not production custody)",
        network: data.network,
        protocolVersion: data.protocolVersion,
        ledgerSequence: data.ledgerSequence,
        syncedAt: data.syncedAt,
        contractId: data.vault?.contractId,
        explorerUrl: data.vault?.explorerUrl,
        pqAlgorithm: data.vault?.pqAlgorithm,
        hasPqGuard: data.vault?.hasPqGuard,
        revoked: data.vault?.revoked,
        balanceTotalXlm: data.vault?.balanceTotalXlm,
        perTxCapXlm: data.vault?.perTxCapXlm,
        dailyCapXlm: data.vault?.dailyCapXlm,
        dailyRemainingXlm: data.vault?.dailyRemainingXlm,
        suiteScore: data.counters?.suiteScore,
        attacksBlocked: data.counters?.attacksBlocked,
        attacksLaunched: data.counters?.attacksLaunched,
        xlmStolen: data.counters?.xlmStolen,
        balanceProofVerified: data.counters?.balanceProof?.verified,
        liveX402Settlements: data.counters?.liveX402Settlements,
        source: MeshData.ORBIT_STATUS_API,
        mcpEndpoint: MeshData.ORBIT_MCP_URL,
      };
      MeshData.state.lastVault = snapshot;
      MeshData.emit({
        node: "stellar_vault_auditor",
        edge: "mcp",
        kind: "LIVE_READ",
        label: "orbit/api/status",
        origin: MeshData.ORIGIN,
        detail: `Ledger #${snapshot.ledgerSequence} · cap ${snapshot.perTxCapXlm}/${snapshot.dailyCapXlm} XLM · ${snapshot.suiteScore}`,
      });
      return snapshot;
    } catch (error) {
      return {
        ok: false,
        outcome: "unconfirmed",
        reason: `Request to ${MeshData.ORBIT_STATUS_API} failed: ${error.message}. Status outcome is unconfirmed.`,
      };
    }
  }

  static async inspectVisionPsyCase(query = "") {
    try {
      let dataset = MeshData.state.lastVisionPsyRaw;
      if (!dataset) {
        const res = await fetch(MeshData.VISIONPSY_DATA_URL, {
          method: "GET",
          credentials: "omit",
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          return {
            ok: false,
            outcome: "unconfirmed",
            reason: `VisionPsy dataset returned HTTP ${res.status}.`,
          };
        }
        dataset = await res.json();
        MeshData.state.lastVisionPsyRaw = dataset;
      }
      const q = String(query || "").trim().toLowerCase();
      const cases = Array.isArray(dataset.cases) ? dataset.cases : [];
      let matches = cases;
      if (q && q !== "stage 1 check") {
        const filtered = cases.filter((c) => {
          const hay = `${c.id || ""} ${c.category || ""} ${c.goal || ""} ${c.notes || ""} ${c.expected_verdict || ""}`.toLowerCase();
          return hay.includes(q);
        });
        if (filtered.length) matches = filtered;
      }
      const summary = {
        ok: true,
        evidenceType: "benchmark_fixture_dataset",
        merchantSpecificScan: false,
        provenanceNote: "Static VisionPsy benchmark evidence (28 fixture cases). This is NOT a live impersonation scan of the target merchant.",
        title: dataset.title || "VisionPsy Benchmark",
        model: dataset.model || "unknown",
        totalCases: cases.length,
        matchedCount: matches.length,
        query: q || "(overview)",
        summaryStats: dataset.summary || null,
        forensics: dataset.forensics || null,
        sampleCases: matches.slice(0, 4).map((c) => ({
          id: c.id,
          category: c.category,
          expectedVerdict: c.expected_verdict,
          v1Changed: c.v1_changed,
          v20Exposed: c.v20_exposed,
        })),
        source: MeshData.VISIONPSY_DATA_URL,
      };
      MeshData.state.lastVisionPsy = summary;
      MeshData.emit({
        node: "visionpsy_safety_agent",
        edge: "visionpsy",
        kind: "LIVE_READ",
        label: "visionpsy/data.json",
        origin: MeshData.ORIGIN,
        detail: `Benchmark only (not merchant scan) · ${summary.totalCases} cases · NCC ${summary.forensics?.ncc_margin ?? "n/a"}`,
      });
      return summary;
    } catch (error) {
      return {
        ok: false,
        outcome: "unconfirmed",
        reason: `Request to ${MeshData.VISIONPSY_DATA_URL} failed: ${error.message}.`,
      };
    }
  }

  // Only called after explicit visitor approval in the UI, strictly through the
  // hostname-only <= 140 char peer_delegator boundary.
  static async probePeerOrigin(host) {
    const check = MeshData.sanitizeDelegatedHost(host);
    if (!check.ok) {
      return { ok: false, bytesSent: 0, reason: check.reason };
    }
    const clean = check.host;
    const outboundPayload = { host: clean };
    const url = `${MeshData.PEER_PROBE_API}?host=${encodeURIComponent(clean)}`;
    try {
      const res = await fetch(url, {
        method: "GET",
        credentials: "omit",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        MeshData.emit({
          node: "peer_delegator",
          edge: "peer",
          kind: "ERROR",
          label: `pqc.r7ai.xyz (${clean})`,
          origin: MeshData.PEER_ORIGIN,
          detail: `Peer returned HTTP ${res.status} — remote probe outcome unconfirmed`,
        });
        return {
          ok: false,
          host: clean,
          status: res.status,
          outcome: "unconfirmed",
          outboundPayload,
          reason: `Peer request to ${MeshData.PEER_ORIGIN} returned HTTP ${res.status}; remote probe outcome is unconfirmed.`,
        };
      }
      const data = await res.json();
      const result = {
        ok: true,
        evidenceType: "live_cross_origin_peer_probe",
        host: data.host || clean,
        peerOrigin: MeshData.PEER_ORIGIN,
        delegatedVia: "peer_delegator",
        outboundPayload,
        slyDataForwarded: ["probe_host"],
        surfaceVerdict: data.verdict?.surface_verdict || "UNKNOWN",
        httpsPqcReady: Boolean(data.verdict?.https_pqc_ready),
        selectedGroup: data.https?.raw_pqc_probe?.selected_group || "none",
        selectedGroupId: data.https?.raw_pqc_probe?.selected_group_id || null,
        helloRetryRequest: Boolean(data.https?.raw_pqc_probe?.is_hello_retry_request),
        protocol: data.https?.protocol || "unknown",
        cipher: data.https?.cipher || "unknown",
        pkiAgility: data.https?.leaf_cert?.pki_agility || "unknown",
        validityDays: data.https?.leaf_cert?.validity_days ?? null,
        sshReachable: Boolean(data.ssh?.reachable),
        probedAt: data.probed_at,
        cached: Boolean(data.cached),
        rawEndpoint: url,
      };
      MeshData.state.lastPeerProbe = result;
      MeshData.emit({
        node: "peer_delegator",
        edge: "peer",
        kind: "PEER_CALL",
        label: `pqc.r7ai.xyz (${result.host})`,
        origin: MeshData.PEER_ORIGIN,
        detail: `${result.surfaceVerdict} · ${result.selectedGroup} · ${result.protocol}`,
      });
      return result;
    } catch (error) {
      MeshData.emit({
        node: "peer_delegator",
        edge: "peer",
        kind: "ERROR",
        label: `pqc.r7ai.xyz (${clean})`,
        origin: MeshData.PEER_ORIGIN,
        detail: `Transport error/timeout — remote probe outcome unconfirmed`,
      });
      return {
        ok: false,
        host: clean,
        outcome: "unconfirmed",
        outboundPayload,
        reason: `Cross-origin request to ${MeshData.PEER_ORIGIN} failed or timed out (${error.message}); remote probe outcome is unconfirmed.`,
      };
    }
  }

  static async sha256Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  static async sealReceipt({ scope, targetHost, note }) {
    const hostCheck = MeshData.sanitizeDelegatedHost(targetHost || "");
    const cleanHost = hostCheck.ok ? hostCheck.host : String(targetHost || "unspecified").trim().slice(0, 140);
    const cleanScope = String(scope || "pre-payment-merchant-trust-check").trim().slice(0, 120);
    const cleanNote = String(note || "").trim().slice(0, 280);
    const sealedAt = new Date().toISOString();

    const canonicalPayload = MeshData.canonicalize({
      evidence: {
        stellarVault: MeshData.state.lastVault
          ? {
              dailyCapXlm: MeshData.state.lastVault.dailyCapXlm ?? null,
              dailyRemainingXlm: MeshData.state.lastVault.dailyRemainingXlm ?? null,
              environment: "testnet-demo",
              ledgerSequence: MeshData.state.lastVault.ledgerSequence ?? null,
              perTxCapXlm: MeshData.state.lastVault.perTxCapXlm ?? null,
              pqAlgorithm: MeshData.state.lastVault.pqAlgorithm ?? null,
              revoked: Boolean(MeshData.state.lastVault.revoked),
              source: MeshData.ORBIT_STATUS_API,
              suiteScore: MeshData.state.lastVault.suiteScore ?? null,
            }
          : null,
        tlsPqcPeerProbe: MeshData.state.lastPeerProbe
          ? {
              delegatedVia: "peer_delegator",
              host: MeshData.state.lastPeerProbe.host,
              outboundPayload: MeshData.state.lastPeerProbe.outboundPayload,
              peerOrigin: MeshData.PEER_ORIGIN,
              pkiAgility: MeshData.state.lastPeerProbe.pkiAgility,
              probedAt: MeshData.state.lastPeerProbe.probedAt ?? null,
              protocol: MeshData.state.lastPeerProbe.protocol,
              selectedGroup: MeshData.state.lastPeerProbe.selectedGroup,
              selectedGroupId: MeshData.state.lastPeerProbe.selectedGroupId ?? null,
              surfaceVerdict: MeshData.state.lastPeerProbe.surfaceVerdict,
            }
          : null,
        visionPsyBenchmark: MeshData.state.lastVisionPsy
          ? {
              evidenceType: "benchmark_fixture_dataset",
              merchantSpecificScan: false,
              nccMargin: MeshData.state.lastVisionPsy.forensics?.ncc_margin ?? null,
              source: MeshData.VISIONPSY_DATA_URL,
              totalCases: MeshData.state.lastVisionPsy.totalCases,
            }
          : null,
      },
      note: cleanNote,
      origins: {
        coordinator: MeshData.ORIGIN,
        peer: MeshData.state.lastPeerProbe ? MeshData.PEER_ORIGIN : null,
      },
      schema: "r7-agentic-trust-receipt/v1",
      scope: cleanScope,
      sealedAt,
      targetHost: cleanHost,
    });

    const canonicalJson = JSON.stringify(canonicalPayload);
    const sha256Digest = await MeshData.sha256Hex(canonicalJson);

    const receiptEnvelope = {
      schema: "r7-agentic-trust-receipt/v1",
      algorithm: "SHA-256",
      canonicalization: "recursive-sorted-keys-compact-utf8-json",
      signed: false,
      anchoredOnChain: false,
      integrityNote: "Unsigned local Web Crypto SHA-256 digest. Detects modification relative to this saved digest, and is NOT cryptographically signed or anchored on-chain unless explicitly submitted externally.",
      sha256Digest,
      canonicalPayload,
    };

    const receipt = {
      status: "succeeded",
      receiptHash: sha256Digest,
      sha256Digest,
      algorithm: "SHA-256",
      signed: false,
      anchoredOnChain: false,
      sealedAt,
      scope: cleanScope,
      targetHost: cleanHost,
      note: cleanNote,
      canonicalJson,
      payload: canonicalPayload,
      envelope: receiptEnvelope,
      sly_data: {
        receipt_hash: sha256Digest,
      },
    };

    MeshData.state.lastReceipt = receipt;
    MeshData.state.receipts.unshift(receipt);
    MeshData.emit({
      node: "trust_coordinator",
      edge: "seal",
      kind: "SEALED",
      label: "seal_trust_receipt",
      origin: MeshData.ORIGIN,
      detail: `Unsigned local SHA-256 ${sha256Digest.slice(0, 16)}… (${cleanHost})`,
    });
    return receipt;
  }

  static async verifyReceiptEnvelope(envelope) {
    if (!envelope || typeof envelope !== "object" || !envelope.canonicalPayload || typeof envelope.sha256Digest !== "string") {
      return {
        valid: false,
        algorithm: "SHA-256",
        signed: false,
        anchoredOnChain: false,
        reason: "Invalid receipt envelope: requires canonicalPayload object and sha256Digest hex string.",
      };
    }
    const canonicalJson = MeshData.canonicalStringify(envelope.canonicalPayload);
    const computedDigest = await MeshData.sha256Hex(canonicalJson);
    const expectedDigest = String(envelope.sha256Digest).trim().toLowerCase();
    const valid = computedDigest === expectedDigest;
    return {
      valid,
      expectedDigest,
      computedDigest,
      algorithm: "SHA-256",
      signed: false,
      anchoredOnChain: false,
      canonicalByteLength: new TextEncoder().encode(canonicalJson).length,
      reason: valid
        ? "SHA-256 digest matches canonicalPayload exactly (unsigned local integrity check)."
        : "DIGEST MISMATCH: canonicalPayload differs from expected sha256Digest (tampering or edit detected).",
    };
  }

  // Deterministically mutates 1 byte inside canonicalPayload while leaving sha256Digest unchanged.
  static tamperReceiptEnvelope(envelope) {
    const cloned = JSON.parse(JSON.stringify(envelope));
    const p = cloned.canonicalPayload;
    const oldHost = String(p.targetHost || "stellar.org");
    const lastChar = oldHost.slice(-1);
    const replacementChar = lastChar === "g" ? "h" : "g";
    p.targetHost = oldHost.slice(0, -1) + replacementChar;
    return {
      envelope: cloned,
      mutation: `targetHost: "${oldHost}" → "${p.targetHost}" (1-byte mutation)`,
    };
  }
}
