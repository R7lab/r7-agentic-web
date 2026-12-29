// Shared read-only data fetchers and Web Crypto SHA-256 receipt sealer for R7 Agentic Trust Mesh.
// Zero secrets, zero private keys, zero server writes.

export class MeshData {
  static ORIGIN = "https://r7ai.xyz";
  static PEER_ORIGIN = "https://pqc.r7ai.xyz";
  static PEER_NETWORK_URL = "https://pqc.r7ai.xyz/agentic/pqc_radar_peer";
  static PEER_PROBE_API = "https://pqc.r7ai.xyz/api/probe";
  static ORBIT_STATUS_API = "https://r7ai.xyz/orbit/api/status";
  static ORBIT_MCP_URL = "https://r7ai.xyz/orbit/mcp";
  static VISIONPSY_DATA_URL = "https://r7ai.xyz/visionpsy/data.json";

  static state = {
    lastVault: null,
    lastVisionPsy: null,
    lastPeerProbe: null,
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
      if (MeshData.state.trace.length > 40) {
        MeshData.state.trace.length = 40;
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

  static normalizeHost(raw) {
    let text = String(raw || "").trim();
    if (!text) return "cloudflare.com";
    try {
      if (/^https?:\/\//i.test(text)) {
        text = new URL(text).hostname;
      }
    } catch {
      // Fall through to cleanup.
    }
    text = text.replace(/\/.*$/, "").replace(/:\d+$/, "").toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(text) || !text.includes(".")) {
      return null;
    }
    return text;
  }

  static getOverview() {
    const overview = {
      ok: true,
      mesh: "R7 Agentic Trust Mesh",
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
      linkedPeers: [
        {
          name: "pqc_radar_peer",
          origin: MeshData.PEER_ORIGIN,
          url: MeshData.PEER_NETWORK_URL,
          requiresVisitorConsent: true,
          slyDataAllowedOut: ["probe_host"],
          slyDataAllowedIn: ["receipt_hash"],
        },
      ],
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
      detail: "4 internal agents · 1 live MCP · 1 cross-origin peer",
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
          reason: `Orbit status endpoint returned HTTP ${res.status}.`,
        };
      }
      const data = await res.json();
      const snapshot = {
        ok: true,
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
      };
      MeshData.state.lastVault = snapshot;
      MeshData.emit({
        node: "stellar_vault_auditor",
        edge: "mcp",
        kind: "LIVE_READ",
        label: "orbit/api/status",
        origin: MeshData.ORIGIN,
        detail: `Ledger #${snapshot.ledgerSequence} · ${snapshot.balanceTotalXlm} XLM · Suite ${snapshot.suiteScore} · ${snapshot.attacksBlocked}/${snapshot.attacksLaunched} blocked`,
      });
      return snapshot;
    } catch (error) {
      return {
        ok: false,
        reason: `Could not reach ${MeshData.ORBIT_STATUS_API}: ${error.message}`,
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
        detail: `${summary.totalCases} cases · forensics ${summary.forensics?.case_id || "n/a"} (NCC margin ${summary.forensics?.ncc_margin ?? "n/a"})`,
      });
      return summary;
    } catch (error) {
      return {
        ok: false,
        reason: `Could not reach ${MeshData.VISIONPSY_DATA_URL}: ${error.message}`,
      };
    }
  }

  // Only called after explicit visitor approval in the UI!
  static async probePeerOrigin(host) {
    const clean = MeshData.normalizeHost(host);
    if (!clean) {
      return { ok: false, reason: "Provide a valid public hostname such as cloudflare.com or stellar.org." };
    }
    const url = `${MeshData.PEER_PROBE_API}?host=${encodeURIComponent(clean)}`;
    try {
      const res = await fetch(url, {
        method: "GET",
        credentials: "omit",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        return {
          ok: false,
          host: clean,
          reason: `Peer PQC-Radar returned HTTP ${res.status}.`,
        };
      }
      const data = await res.json();
      const result = {
        ok: true,
        host: data.host || clean,
        peerOrigin: MeshData.PEER_ORIGIN,
        surfaceVerdict: data.verdict?.surface_verdict || "UNKNOWN",
        httpsPqcReady: Boolean(data.verdict?.https_pqc_ready),
        selectedGroup: data.https?.raw_pqc_probe?.selected_group || "none",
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
      return {
        ok: false,
        host: clean,
        reason: `Cross-origin probe to ${MeshData.PEER_ORIGIN} failed: ${error.message}`,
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
    const cleanHost = String(targetHost || "none").trim().slice(0, 253);
    const cleanScope = String(scope || "mesh-audit").trim().slice(0, 120);
    const cleanNote = String(note || "").trim().slice(0, 280);
    const sealedAt = new Date().toISOString();
    const payload = {
      schema: "r7-agentic-trust-receipt/v1",
      sealedAt,
      scope: cleanScope,
      targetHost: cleanHost,
      note: cleanNote,
      origins: {
        coordinator: MeshData.ORIGIN,
        peer: MeshData.state.lastPeerProbe ? MeshData.PEER_ORIGIN : null,
      },
      evidence: {
        stellarLedger: MeshData.state.lastVault?.ledgerSequence ?? null,
        stellarSuiteScore: MeshData.state.lastVault?.suiteScore ?? null,
        visionPsyCases: MeshData.state.lastVisionPsy?.totalCases ?? null,
        pqcVerdict: MeshData.state.lastPeerProbe?.surfaceVerdict ?? null,
        pqcSelectedGroup: MeshData.state.lastPeerProbe?.selectedGroup ?? null,
      },
    };
    const canonical = JSON.stringify(payload);
    const receiptHash = await MeshData.sha256Hex(canonical);
    const receipt = {
      status: "succeeded",
      receiptHash,
      algorithm: "SHA-256",
      sealedAt,
      scope: cleanScope,
      targetHost: cleanHost,
      note: cleanNote,
      payload,
      sly_data: {
        receipt_hash: receiptHash,
      },
    };
    MeshData.state.receipts.unshift(receipt);
    MeshData.emit({
      node: "trust_coordinator",
      edge: "seal",
      kind: "SEALED",
      label: "seal_trust_receipt",
      origin: MeshData.ORIGIN,
      detail: `SHA-256 ${receiptHash.slice(0, 16)}… (${cleanScope})`,
    });
    return receipt;
  }
}
