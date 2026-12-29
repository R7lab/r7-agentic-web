# R7 Agentic Trust Mesh

Two real, live HTTPS Open Agentic Web sites (MVP Profile 0.3) built for the **Open Agentic Web Challenge** (Devpost · Cognizant AI Lab + MIT NANDA + Mozilla + AWS).

![R7 Agentic Trust Mesh — 5-second dual-origin flow demo](./assets/agentic-mesh-demo.gif)

## Live Sites

| Role | Live URL | Network URL | Manifest |
| --- | --- | --- | --- |
| **Primary Coordinator** | [`https://r7ai.xyz/agentic/`](https://r7ai.xyz/agentic/) | `https://r7ai.xyz/agentic/r7_trust_mesh` | [`agent-manifest.json`](https://r7ai.xyz/agentic/agent-manifest.json) |
| **Cross-Origin Peer** | [`https://pqc.r7ai.xyz/agentic/`](https://pqc.r7ai.xyz/agentic/) | `https://pqc.r7ai.xyz/agentic/pqc_radar_peer` | [`agent-manifest.json`](https://pqc.r7ai.xyz/agentic/agent-manifest.json) |

Both sites are pure static bundles served via HTTPS with `Access-Control-Allow-Origin: *` and clean `OPTIONS` `204` preflight responses — **zero new backend daemons**.

## Architecture

```text
https://r7ai.xyz/agentic/  (r7_trust_mesh — 4 internal agents)
├── trust_coordinator (front_man)
│   ├── stellar_vault_auditor ──► https://r7ai.xyz/orbit/mcp (live CORS MCP · Protocol 30 ML-DSA-44)
│   ├── visionpsy_safety_agent ─► https://r7ai.xyz/visionpsy/data.json (28 live deception cases)
│   ├── peer_delegator ─────────► https://pqc.r7ai.xyz/agentic/pqc_radar_peer (consent-gated!)
│   ├── website_seal_trust_receipt (irreversible · confirm dialog · local Web Crypto SHA-256)
│   └── bridge/action-bridge.html (read-only cross-site actions: get_mesh_overview, get_vault_snapshot)
│
https://pqc.r7ai.xyz/agentic/  (pqc_radar_peer — 2 internal agents)
├── pqc_radar_agent (front_man)
│   ├── pqc_verdict_analyst
│   ├── website_probe_tls_pqc ──► https://pqc.r7ai.xyz/api/probe?host=... (live raw TLS 1.3 ML-KEM)
│   ├── website_export_pqc_dossier (irreversible · confirm dialog · local Web Crypto SHA-256)
│   ├── https://r7ai.xyz/agentic/r7_trust_mesh (bidirectional peer link · consent-gated!)
│   └── bridge/action-bridge.html (read-only cross-site action: probe_tls_pqc)
```

## Key Capabilities

- **5-Second Zero-Key Interactive Mode**: Visitors can inspect live Stellar Protocol 30 Testnet `AgentVault` status, query VisionPsy homoglyph forensics, trigger a consent-gated cross-origin TLS 1.3 ML-KEM probe to `pqc.r7ai.xyz`, and seal a local Web Crypto `SHA-256` receipt without pasting an API key.
- **Full BYOK Reference Runtime**: Ships the official Apache-2.0 browser runtime (`skills/agentify-website/runtime/`) for OpenAI-compatible routers (Otari US/EU, OpenRouter, OpenAI, Gemini, Anthropic, Groq, Mistral, DeepSeek, etc.). Visitor keys stay strictly in the browser and never touch peer origins or MCP servers.
- **Deny-by-Default `sly_data`**: Explicit named allowlists only (`probe_host`, `receipt_hash`) — zero wildcards, zero boolean pass-throughs.
- **Explicit Consent & Confirmation**: Cross-origin peer calls require explicit visitor approval naming the destination origin and exact request; irreversible receipt/dossier sealing requires explicit confirmation via modal `<dialog>`.
- **100% Stage 1 Conformance (`check_site.mjs`)**: See [`CONFORMANCE.md`](./CONFORMANCE.md) for full verbatim validation logs for both origins (`Result: PASS`, zero failures, zero runtime warnings).

## Root `/agent-manifest.json`?

Not needed. Both sites publish cleanly at subpath bases (`/agentic/`) with `<link rel="agent-manifest" href="./agent-manifest.json">` in each page `<head>`, avoiding any conflict with existing routes on `r7ai.xyz` or `pqc.r7ai.xyz`.

## License

MIT License for our site files, manifests, networks, bridge actions, and UI ([`LICENSE`](./LICENSE)). Upstream `runtime/` directories remain Apache-2.0 ([`NOTICE.md`](./NOTICE.md)).
