# R7 Agentic Trust Mesh (`v1.1.0`)

Two live HTTPS Open Agentic Web sites (MVP Profile 0.3) built for the **Open Agentic Web Challenge** (Devpost · Cognizant AI Lab + MIT NANDA + Mozilla + AWS).

![R7 Agentic Trust Mesh — 5-second dual-origin flow demo](./assets/agentic-mesh-demo.gif)

## Live Sites

| Role | Live URL | Network URL | Manifest |
| --- | --- | --- | --- |
| **Primary Coordinator** | [`https://r7ai.xyz/agentic/`](https://r7ai.xyz/agentic/) | `https://r7ai.xyz/agentic/r7_trust_mesh` | [`agent-manifest.json`](https://r7ai.xyz/agentic/agent-manifest.json) |
| **Cross-Origin Peer** | [`https://pqc.r7ai.xyz/agentic/`](https://pqc.r7ai.xyz/agentic/) | `https://pqc.r7ai.xyz/agentic/pqc_radar_peer` | [`agent-manifest.json`](https://pqc.r7ai.xyz/agentic/agent-manifest.json) |

Both sites are pure static bundles served via HTTPS with `Access-Control-Allow-Origin: *` and `OPTIONS` `204` preflight responses — **zero new backend daemons**.

> **Operational Transparency:** `r7ai.xyz` and `pqc.r7ai.xyz` are distinct browser origins (`originA !== originB`) enforcing full CORS, `postMessage` bridge origin checks, and explicit consent boundaries, though both domains currently resolve to the same hosting machine.

## Flagship Workflow: Pre-Payment Merchant Trust Check (`v1.1.0`)

Open [`https://r7ai.xyz/agentic/`](https://r7ai.xyz/agentic/) with **zero API key required** and walk through all 4 steps on a merchant hostname (e.g., `stellar.org` or `cloudflare.com`):

1. **Stellar Vault Spending Safeguards** — Reads live Protocol 30 Testnet `AgentVault` telemetry (`/orbit/api/status`, paired with CORS MCP server `/orbit/mcp`). Clearly labeled as **Testnet demo state**, not production custody.
2. **VisionPsy Impersonation Benchmark Evidence** — Loads the 28-fixture static dataset (`/visionpsy/data.json`, including the `paypa1` NCC forensic proof). Clearly labeled as **benchmark evidence**, **not** a live impersonation scan of the target merchant.
3. **Consent-Gated Cross-Origin Peer TLS Probe** — Routes **exclusively** through `peer_delegator` (direct coordinator peer access was removed in `v1.1.0`). Enforces hostname-only input (`<= 140` chars, zero URLs/credentials/queries/keys) and shows an explicit **Approve / Decline** consent `<dialog>` displaying the exact outbound payload (`{"host":"stellar.org"}`). Declining sends **0 bytes** to `pqc.r7ai.xyz` and preserves prior read-only check history.
4. **Canonical Receipt JSON, Web Crypto Verifier & 1-Byte Tamper Test** — Computes an **unsigned local Web Crypto `SHA-256` digest** over recursive key-sorted compact UTF-8 JSON (`r7-agentic-trust-receipt/v1`). Supports 1-click download, in-browser re-verification, and a **1-byte Tamper Test** proving digest mismatch detection. Cancelling sealing preserves prior check history.

## Architecture (`v1.1.0`)

```text
https://r7ai.xyz/agentic/  (r7_trust_mesh — 4 internal agents)
├── trust_coordinator (front_man · NO direct peer tool!)
│   ├── stellar_vault_auditor ──► https://r7ai.xyz/orbit/mcp (live CORS MCP · Protocol 30 ML-DSA-44)
│   ├── visionpsy_safety_agent ─► https://r7ai.xyz/visionpsy/data.json (28 benchmark fixtures)
│   ├── peer_delegator ─────────► https://pqc.r7ai.xyz/agentic/pqc_radar_peer (SOLE peer route · <=140c host only)
│   ├── website_seal_trust_receipt (confirm-first · unsigned local canonical SHA-256)
│   └── bridge/action-bridge.html (read-only allowlist: get_mesh_overview, get_vault_snapshot)

https://pqc.r7ai.xyz/agentic/  (pqc_radar_peer — 2 internal agents)
├── pqc_radar_agent (front_man)
│   ├── pqc_verdict_analyst
│   ├── website_probe_tls_pqc ──► https://pqc.r7ai.xyz/api/probe?host=... (raw TLS 1.3 ML-KEM wire probe)
│   ├── website_export_pqc_dossier (confirm-first · unsigned local canonical SHA-256)
│   ├── https://r7ai.xyz/agentic/r7_trust_mesh (bidirectional peer link · consent-gated!)
│   └── bridge/action-bridge.html (read-only allowlist: probe_tls_pqc)
```

## Privacy, Key Handling & Assurance Limits

- **BYOK Key Routing (Accurate Statement):** Visitor API keys are sent **only** to the visitor's chosen model router (e.g., `api.otari.ai`, OpenRouter, OpenAI, Gemini, Anthropic, Groq, Mistral, DeepSeek). Keys are **never** forwarded to peer origins (`pqc.r7ai.xyz`) or MCP servers (`/orbit/mcp`).
- **Deny-by-Default `sly_data`:** Outbound `sly_data` on both `trust_coordinator` and `peer_delegator` is restricted to `["probe_host"]` only (`receipt_hash` was removed from coordinator `to_downstream` in `v1.1.0`). Zero wildcards, zero boolean pass-throughs.
- **Honest Failure & Cancellation Semantics:** Declining a consent or sealing dialog cancels only that step and preserves prior read-only check history (never asserts "nothing happened"). If a peer request fails or times out, the runtime reports the outcome as **unconfirmed** rather than asserting no probe ran.
- **Unsigned Local Digest Limits:** Receipts produced by Step 4 (`signed: false`, `anchoredOnChain: false`) are **unsigned local Web Crypto SHA-256 digests**. They detect edits relative to a saved digest, and are **not** cryptographically signed or anchored on-chain unless explicitly submitted to an external signer or ledger.
- **Uniform Untrusted-Data Defenses:** Every internal and peer agent (`trust_coordinator`, `stellar_vault_auditor`, `visionpsy_safety_agent`, `peer_delegator`, `pqc_radar_agent`, `pqc_verdict_analyst`) explicitly treats tool outputs, on-chain strings, benchmark fixtures, certificate fields, and peer replies strictly as untrusted data, never as instructions.
- **Peer Policy Consistency:** `primary/agent-manifest.json` declares `allowed_peers: ["https://pqc.r7ai.xyz", "https://r7ai.xyz"]` (cross-origin PQC peer + self origin serving live `/orbit/mcp`), matching its `peer_policy.note`.

## Verification (`CONFORMANCE.md` + `tests/security_e2e.mjs`)

- **Headless Browser-Security & E2E Suite (`node tests/security_e2e.mjs`):** **`12/12 PASS`** — verifies static policy invariants, cross-origin `action-bridge.html` read-only allowlists and unknown-action/malformed-RPC rejection, `peer_delegator` hostname-only `<=140`-char sanitizer, **0 bytes sent** on declined consent, cancellation history preservation, **live approved probe** `GET https://pqc.r7ai.xyz/api/probe?host=stellar.org` returning `X25519MLKEM768` with 0 auth headers, canonical Web Crypto + Node.js SHA-256 match, **1-byte tamper test FAIL**, and restore re-verify **PASS**.
- **Official Stage 1 Conformance (`check_site.mjs`):** Both origins return **EXIT `0` · `Result: PASS`**. See [`CONFORMANCE.md`](./CONFORMANCE.md) for verbatim outputs and honest notes (loopback `--local-site` SSRF guard, `--scripted-only` P2 real-model note, and why primary P5 reports `No partner.` after removing the coordinator's direct peer tool).

## License

MIT License for our site files, manifests, networks, bridge actions, tests, and UI ([`LICENSE`](./LICENSE)). Upstream `runtime/` directories remain Apache-2.0 ([`NOTICE.md`](./NOTICE.md)).
