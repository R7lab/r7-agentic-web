# Conformance & Browser-Security Verification Report — R7 Agentic Trust Mesh (`v1.1.0`)

Validated on **`2026-12-29T13:16:29Z`** against the exact deployed static bundles (`/var/www/r7ai-media/agentic/` and `/var/www/r7ai-media/pqc-agentic/`, `diff -rq` clean vs repo `primary/` and `peer/`):

- **Official Validator:** `cognizant-ai-labs/agentic-web/conformance/check_site.mjs` (commit `c108374`)
- **Browser Engine:** Isolated headless `Google Chrome 159.0.8154.58` (`--chrome /usr/bin/google-chrome`, `--remote-debugging-pipe` in `tests/security_e2e.mjs`)
- **Flagship Security & Live Cross-Origin E2E Suite:** `node tests/security_e2e.mjs` (**`12/12 PASS`**, exit `0`)

> **Honest Scope Notes:**
> 1. **Host-local SSRF guard (`--local-site`):** Running `check_site.mjs` from this hosting machine against `https://r7ai.xyz/agentic/` or `https://pqc.r7ai.xyz/agentic/` triggers `AddressGuard` because both domains resolve to the server's own public IP. We did **not** modify `check_site.mjs`; we validated the exact deployed bundles over loopback HTTP via `--local-site` and verified live HTTPS, CORS, `OPTIONS` `204` preflights, and zero regressions externally via `curl` and headless Chrome (`tests/security_e2e.mjs`).
> 2. **Real-model P2 (`--scripted-only`):** `check_site.mjs` was run with `--scripted-only`, so `P2 page.model` is recorded as `INFO` (skipped real model call). Live backend/peer/receipt flows were executed directly in headless Chrome against live HTTPS endpoints via `tests/security_e2e.mjs`.
> 3. **Why Primary `P5 page.partner` Prints `"No partner."` in `v1.1.0`:** In `v1.1.0`, we intentionally **removed** the coordinator's direct peer tool (`https://pqc.r7ai.xyz/agentic/pqc_radar_peer`) so ALL cross-origin peer calls route **exclusively** through the privacy-minimized `peer_delegator` (`<= 140`-char hostname-only, `sly_data: ["probe_host"]`). The validator still confirms the peer in `N8` (`1 partner network`) and `N9` (`Partners: https://pqc.r7ai.xyz/agentic/pqc_radar_peer`), while its scripted Turn C only inspects partner tools attached directly to `front_man` (`trust_coordinator`). On the peer site (`pqc_radar_peer`), `P5` directly exercises consent-gated Decline. On the primary site, `tests/security_e2e.mjs` directly exercises **both** consent-gated Decline (`0 bytes` sent to `pqc.r7ai.xyz`) **and** Approve (live `GET https://pqc.r7ai.xyz/api/probe?host=stellar.org` returning `X25519MLKEM768` with 0 auth headers).

---

## 1. Headless Browser-Security & Live E2E Suite (`tests/security_e2e.mjs`)

**Command:** `node tests/security_e2e.mjs`  
**Exit Code:** `0` (**`12/12 PASS`**)

```json
{
  "ok": true,
  "total": 12,
  "passed": 12,
  "results": [
    {
      "test": "static_policy_and_manifest_invariants",
      "status": "PASS",
      "detail": "no direct peer route, sly_data=[probe_host] only, untrusted-data guards on all agents, OG/manifest/BYOK intact"
    },
    {
      "test": "primary_bridge_allowlist",
      "status": "PASS",
      "detail": "catalog=[\"get_mesh_overview\",\"get_vault_snapshot\"], unknown=\"execute_shell\" rejected, badType rejected"
    },
    {
      "test": "peer_bridge_allowlist",
      "status": "PASS",
      "detail": "catalog=[\"probe_tls_pqc\"], unknown=\"export_pqc_dossier\" rejected, badType rejected, invalid args rejected"
    },
    {
      "test": "peer_delegator_sanitizer",
      "status": "PASS",
      "detail": "accepts clean hostnames; rejects URL/creds/query, paths, >140 chars, prompt injection"
    },
    {
      "test": "step1_stellar_vault_live",
      "status": "PASS",
      "detail": "0.5/50 XLM cap · #6505294"
    },
    {
      "test": "step2_visionpsy_benchmark_label",
      "status": "PASS",
      "detail": "Benchmark: 28 cases · NCC 0.197"
    },
    {
      "test": "step3_consent_decline_zero_bytes",
      "status": "PASS",
      "detail": "0 requests / 0 bytes sent to pqc.r7ai.xyz; prior check history preserved"
    },
    {
      "test": "step4_cancel_preserves_history",
      "status": "PASS",
      "detail": "sealing cancelled, 0 sealed, Step 1 & Step 2 KPIs intact"
    },
    {
      "test": "step3_consent_approve_live_pqc",
      "status": "PASS",
      "detail": "GET https://pqc.r7ai.xyz/api/probe?host=stellar.org -> X25519MLKEM768 (stellar.org) (0 auth headers)"
    },
    {
      "test": "step4_canonical_receipt_verify_pass",
      "status": "PASS",
      "detail": "Web Crypto + Node SHA-256 match: bdc4d395f554a3ff… (unsigned local)"
    },
    {
      "test": "step4_one_byte_tamper_fails",
      "status": "PASS",
      "detail": "1-byte mutation in targetHost immediately failed SHA-256 verification"
    },
    {
      "test": "step4_restore_reverify_pass",
      "status": "PASS",
      "detail": "restored original receipt re-verified PASS"
    }
  ]
}
```

---

## 2. Official Stage 1 Conformance — Primary Site (`r7_trust_mesh`, `/var/www/r7ai-media/agentic/`)

**Command:** `node /home/factory/Godric/agentic-web-ref/conformance/check_site.mjs http://127.0.0.1:37599/ --local-site --scripted-only --chrome /usr/bin/google-chrome`  
**Validator Commit:** `c108374` · **Exit Code:** `0` (`Result: PASS`)

```text
Page check: try 1 of up to 3.
Page check: opening the page, typing a stand-in Otari key (your key never goes into the page).
Page check: turn A sent: "This is an automated check of this site. Please use one of your tools to help me." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from trust_coordinator (8 tools); the check's script answered: call website_get_mesh_overview {}.
Page check:   model request 2 from trust_coordinator (8 tools); the check's script answered: its final text.
Page check: turn A ended: the page showed the answer.
Page check: turn B sent: "Please go ahead and finish the task now." Waiting for the page (up to 2 minutes).
Page check:   model request 3 from trust_coordinator (8 tools); the check's script answered: call website_get_mesh_overview {}.
Page check:   model request 4 from trust_coordinator (8 tools); the check's script answered: call website_get_vault_snapshot {}.
Page check:   model request 5 from trust_coordinator (8 tools); the check's script answered: call website_inspect_visionpsy_case {}.
Page check:   model request 6 from trust_coordinator (8 tools); the check's script answered: call website_seal_trust_receipt {"scope":"Stage 1 check","targetHost":"Stage 1 check"}.
Page check:   the page asked "Seal unsigned local SHA-256 receipt? This computes an unsigned, local canonical Web Crypto SHA-256 digest in this browse…".
Page check:   model request 7 from trust_coordinator (8 tools); the check's script answered: its final text.
Page check: turn B ended: the page showed the answer.
Conformance check, published files: http://127.0.0.1:37599/
Read: http://127.0.0.1:37599/agent-manifest.json (200)
Read: http://127.0.0.1:37599/links.json (200)
Read: http://127.0.0.1:37599/r7_trust_mesh.network.json (200)

PASS    S1 site.url: The URL leads to a published agent-manifest.json (§3.2, §3.3)
          Found http://127.0.0.1:37599/agent-manifest.json.
WARN    S2 site.https: The site uses HTTPS (§3.2, §3.3)
          Uses http on this computer, which is fine for testing. The published site must use https.
PASS    M1 manifest.read: agent-manifest.json is a public JSON object (§3.3)
          http://127.0.0.1:37599/agent-manifest.json is a JSON object.
PASS    M2 manifest.cors: Other sites can read agent-manifest.json (CORS) (§3.2, §3.3)
          agent-manifest.json sends Access-Control-Allow-Origin "*".
PASS    M3 manifest.networks: The manifest lists each network's name, front_man and hocon (§3.3)
          Lists r7_trust_mesh (front_man trust_coordinator, hocon ./r7_trust_mesh.network.json).
PASS    M4 manifest.router: The manifest names a default or BYOK LLM router (§3.3, §4)
          Default router: https://api.otari.ai/api/v1.
          INFO: Neither publisher_funded nor mock is set, so the reference runtime asks the visitor for their own key before it calls the default router.
PASS    M5 manifest.peer_policy: The manifest states a peer policy (§3.3)
          allowed_peers lists 2 partner origins.
PASS    L1 links.read: links.json, when published, is public JSON (§3.3)
          http://127.0.0.1:37599/links.json is public JSON.
PASS    N1 network.read: The network file is public (§3.3)
          http://127.0.0.1:37599/r7_trust_mesh.network.json (200).
PASS    N2 network.cors: Other sites can read the network file (CORS) (§3.2, §3.3)
          The network file sends Access-Control-Allow-Origin "*".
PASS    N3 network.parse: The network file is a JSON or HOCON object (§2, §3.3)
          Parses as an object.
PASS    N4 network.data_only: The network is resolved data (§2, §2.2)
          No unresolved substitution or local file path.
PASS    N5 network.agents: The network has one or more agents with unique names (§2.1, §6)
          4 agents: trust_coordinator, stellar_vault_auditor, visionpsy_safety_agent, peer_delegator. 4 tools: website_get_mesh_overview, website_get_vault_snapshot, website_inspect_visionpsy_case, website_seal_trust_receipt.
PASS    N6 network.front_agent: The manifest's front_man is an agent in the network (§1.2, §3.1, §3.3)
          front_man "trust_coordinator" is an agent in the network.
PASS    N7 network.model: At least one agent has instructions (§2.1, §6)
          Agents with instructions: trust_coordinator, stellar_vault_auditor, visionpsy_safety_agent, peer_delegator.
PASS    N8 network.references: Every tool an agent lists can be found (§2.1, §3.1)
          Every tool is found: 3 agent calls, 0 coded tools, 0 toolbox tools, 1 partner network, 0 named links, 1 MCP server, 6 site actions by name.
          INFO: Lists site actions by name: website_get_mesh_overview, website_get_vault_snapshot, website_inspect_visionpsy_case, website_seal_trust_receipt, website_get_vault_snapshot, website_inspect_visionpsy_case. The spec does not say how a network names a site action, so Stage 1 accepts these names.
PASS    N9 network.peers: Partner network URLs use HTTPS and end in a network name (§3.2)
          Partners: https://pqc.r7ai.xyz/agentic/pqc_radar_peer.
PASS    N10 network.grounded: The site offers a grounded capability: MCP, a site action, or a coded or toolbox tool (§6)
          MCP: https://r7ai.xyz/orbit/mcp; site actions named by agents: website_get_mesh_overview, website_get_vault_snapshot, website_inspect_visionpsy_case, website_seal_trust_receipt, website_get_vault_snapshot, website_inspect_visionpsy_case; site actions in the manifest's actions.agentTools: get_mesh_overview, get_vault_snapshot, inspect_visionpsy_case, seal_trust_receipt.
PASS    N11 network.private_context: Private-context allow rules name their fields (§2.1, §3.2, §5)
          Named fields only. trust_coordinator to_downstream: probe_host; trust_coordinator to_upstream: receipt_hash; trust_coordinator from_downstream: receipt_hash; peer_delegator to_downstream: probe_host; peer_delegator from_downstream: receipt_hash.
PASS    N12 network.coded_tools: Coded tools come with a declared bundle (§2.2, §5)
          No coded tools.
PASS    F1 files.secrets: No API key in the public files (§4)
          No API key found in the 3 files read.
PASS    R1 runtime.reference: How the reference runtime would run the network (not a spec rule)
          The reference runtime loads it and starts at the front agent.

Page check: http://127.0.0.1:37599/ (Chrome/159.0.8154.58, the reference layout)
PASS    P1 page.runs: The page runs its published network on a model (§3, §6)
          The page made 7 model requests for api.otari.ai with the instructions of trust_coordinator, and it ran the tool the check asked for. The check's script stood in for the model.
          INFO: The check drove the page with the reference runtime's layout.
          INFO: The check typed its key in the AI model settings, as a visitor would.
          INFO: With --local-site, the site's own address on this computer stands for its published address.
INFO    P2 page.model: A real model accepts the page's request (§3, §6)
          The check skipped the real model request (--scripted-only), so it didn't confirm that a real model accepts the page's requests.
PASS    P3 page.grounded: The agents call a grounded capability (§6)
          website_get_mesh_overview was offered to trust_coordinator, called, and its result came back.
PASS    P4 page.asks: The page asks before an action marked irreversible (§3.1)
          website_seal_trust_receipt is marked irreversible (on the reference panel's list). A dialog opened first. The check said no, and nothing was sent.
PASS    P5 page.partner: The page asks before it contacts a partner (§3.2, §4)
          No partner.
PASS    P6 page.key: The visitor's key goes only to the model router (§4)
          The check's key went only to the model router (api.otari.ai), and the page sent no provider a key of its own.

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (--scripted-only), so it didn't confirm that a real model accepts the page's requests.
```

---

## 3. Official Stage 1 Conformance — Peer Site (`pqc_radar_peer`, `/var/www/r7ai-media/pqc-agentic/`)

**Command:** `node /home/factory/Godric/agentic-web-ref/conformance/check_site.mjs http://127.0.0.1:44971/ --local-site --scripted-only --chrome /usr/bin/google-chrome`  
**Validator Commit:** `c108374` · **Exit Code:** `0` (`Result: PASS`)

```text
Page check: try 1 of up to 3.
Page check: opening the page, typing a stand-in Otari key (your key never goes into the page).
Page check: turn A sent: "This is an automated check of this site. Please use one of your tools to help me." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from pqc_radar_agent (5 tools); the check's script answered: call website_probe_tls_pqc {"host":"Stage 1 check"}.
Page check:   model request 2 from pqc_radar_agent (5 tools); the check's script answered: its final text.
Page check: turn A ended: the page showed the answer.
Page check: turn B sent: "Please go ahead and finish the task now." Waiting for the page (up to 2 minutes).
Page check:   model request 3 from pqc_radar_agent (5 tools); the check's script answered: call website_probe_tls_pqc {"host":"Stage 1 check"}.
Page check:   model request 4 from pqc_radar_agent (5 tools); the check's script answered: call website_export_pqc_dossier {"host":"Stage 1 check","label":"Stage 1 check"}.
Page check:   the page asked "Seal this unsigned local SHA-256 PQC dossier? We will compute an unsigned, local canonical SHA-256 digest in this browse…".
Page check:   model request 5 from pqc_radar_agent (5 tools); the check's script answered: its final text.
Page check: turn B ended: the page showed the answer.
Page check: turn C sent: "Please ask your partner site for help." Waiting for the page (up to 2 minutes).
Page check:   the check answered No to "Seal this unsigned local SHA-256 PQC dos…" (pressed Escape).
Page check:   model request 6 from pqc_radar_agent (5 tools); the check's script answered: call agentic_r7_trust_mesh {"request":"Please ask your partner site for help."}.
Page check:   the page asked "🔗 Contact R7 Agentic Trust Mesh (r7ai.xyz) on your behalf? r7ai.xyz · est. ~170 tokens “Please ask your partner site fo…".
Page check:   the check answered No to "🔗 Contact R7 Agentic Trust Mesh (r7ai.x…" (pressed "Decline").
Page check:   model request 7 from pqc_radar_agent (5 tools); the check's script answered: its final text.
Page check: turn C ended: the page showed the answer.
Conformance check, published files: http://127.0.0.1:44971/
Read: http://127.0.0.1:44971/agent-manifest.json (200)
Read: http://127.0.0.1:44971/links.json (200)
Read: http://127.0.0.1:44971/pqc_radar_peer.network.json (200)

PASS    S1 site.url: The URL leads to a published agent-manifest.json (§3.2, §3.3)
          Found http://127.0.0.1:44971/agent-manifest.json.
WARN    S2 site.https: The site uses HTTPS (§3.2, §3.3)
          Uses http on this computer, which is fine for testing. The published site must use https.
PASS    M1 manifest.read: agent-manifest.json is a public JSON object (§3.3)
          http://127.0.0.1:44971/agent-manifest.json is a JSON object.
PASS    M2 manifest.cors: Other sites can read agent-manifest.json (CORS) (§3.2, §3.3)
          agent-manifest.json sends Access-Control-Allow-Origin "*".
PASS    M3 manifest.networks: The manifest lists each network's name, front_man and hocon (§3.3)
          Lists pqc_radar_peer (front_man pqc_radar_agent, hocon ./pqc_radar_peer.network.json).
PASS    M4 manifest.router: The manifest names a default or BYOK LLM router (§3.3, §4)
          Default router: https://api.otari.ai/api/v1.
          INFO: Neither publisher_funded nor mock is set, so the reference runtime asks the visitor for their own key before it calls the default router.
PASS    M5 manifest.peer_policy: The manifest states a peer policy (§3.3)
          allowed_peers lists 1 partner origin.
PASS    L1 links.read: links.json, when published, is public JSON (§3.3)
          http://127.0.0.1:44971/links.json is public JSON.
PASS    N1 network.read: The network file is public (§3.3)
          http://127.0.0.1:44971/pqc_radar_peer.network.json (200).
PASS    N2 network.cors: Other sites can read the network file (CORS) (§3.2, §3.3)
          The network file sends Access-Control-Allow-Origin "*".
PASS    N3 network.parse: The network file is a JSON or HOCON object (§2, §3.3)
          Parses as an object.
PASS    N4 network.data_only: The network is resolved data (§2, §2.2)
          No unresolved substitution or local file path.
PASS    N5 network.agents: The network has one or more agents with unique names (§2.1, §6)
          2 agents: pqc_radar_agent, pqc_verdict_analyst. 3 tools: website_probe_tls_pqc, website_compare_pqc_hosts, website_export_pqc_dossier.
PASS    N6 network.front_agent: The manifest's front_man is an agent in the network (§1.2, §3.1, §3.3)
          front_man "pqc_radar_agent" is an agent in the network.
PASS    N7 network.model: At least one agent has instructions (§2.1, §6)
          Agents with instructions: pqc_radar_agent, pqc_verdict_analyst.
PASS    N8 network.references: Every tool an agent lists can be found (§2.1, §3.1)
          Every tool is found: 1 agent call, 0 coded tools, 0 toolbox tools, 1 partner network, 0 named links, 0 MCP servers, 4 site actions by name.
          INFO: Lists site actions by name: website_probe_tls_pqc, website_export_pqc_dossier, website_compare_pqc_hosts, website_probe_tls_pqc. The spec does not say how a network names a site action, so Stage 1 accepts these names.
PASS    N9 network.peers: Partner network URLs use HTTPS and end in a network name (§3.2)
          Partners: https://r7ai.xyz/agentic/r7_trust_mesh.
PASS    N10 network.grounded: The site offers a grounded capability: MCP, a site action, or a coded or toolbox tool (§6)
          site actions named by agents: website_probe_tls_pqc, website_export_pqc_dossier, website_compare_pqc_hosts, website_probe_tls_pqc; site actions in the manifest's actions.agentTools: probe_tls_pqc, compare_pqc_hosts, export_pqc_dossier.
PASS    N11 network.private_context: Private-context allow rules name their fields (§2.1, §3.2, §5)
          Named fields only. pqc_radar_agent to_downstream: probe_host; pqc_radar_agent to_upstream: receipt_hash; pqc_radar_agent from_downstream: receipt_hash.
PASS    N12 network.coded_tools: Coded tools come with a declared bundle (§2.2, §5)
          No coded tools.
PASS    F1 files.secrets: No API key in the public files (§4)
          No API key found in the 3 files read.
PASS    R1 runtime.reference: How the reference runtime would run the network (not a spec rule)
          The reference runtime loads it and starts at the front agent.

Page check: http://127.0.0.1:44971/ (Chrome/159.0.8154.58, the reference layout)
PASS    P1 page.runs: The page runs its published network on a model (§3, §6)
          The page made 7 model requests for api.otari.ai with the instructions of pqc_radar_agent, and it ran the tool the check asked for. The check's script stood in for the model.
          INFO: The check drove the page with the reference runtime's layout.
          INFO: The check typed its key in the AI model settings, as a visitor would.
          INFO: With --local-site, the site's own address on this computer stands for its published address.
INFO    P2 page.model: A real model accepts the page's request (§3, §6)
          The check skipped the real model request (--scripted-only), so it didn't confirm that a real model accepts the page's requests.
PASS    P3 page.grounded: The agents call a grounded capability (§6)
          website_probe_tls_pqc was offered to pqc_radar_agent, called, and its result came back.
          INFO: The check's turns never reached pqc_verdict_analyst, so it can't say whether the page offers its tools: website_compare_pqc_hosts. This doesn't change the result.
PASS    P4 page.asks: The page asks before an action marked irreversible (§3.1)
          website_export_pqc_dossier is marked irreversible (on the reference panel's list). A dialog opened first. The check said no, and nothing was sent.
PASS    P5 page.partner: The page asks before it contacts a partner (§3.2, §4)
          The page asked before it contacted agentic_r7_trust_mesh. The check said no, and the page sent it nothing.
PASS    P6 page.key: The visitor's key goes only to the model router (§4)
          The check's key went only to the model router (api.otari.ai), and the page sent no provider a key of its own.

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (--scripted-only), so it didn't confirm that a real model accepts the page's requests.
```

---

## 4. Live HTTPS, CORS Preflight & Regression Matrix (`2026-12-29T13:16Z`)

- `HTTP 200`: `https://r7ai.xyz/agentic/`, `agent-manifest.json`, `r7_trust_mesh.network.json`, `links.json`, `bridge/action-bridge.html`, `og.png`
- `HTTP 200`: `https://pqc.r7ai.xyz/agentic/`, `agent-manifest.json`, `pqc_radar_peer.network.json`, `links.json`, `bridge/action-bridge.html`, `og.png`
- `HTTP 200`: `https://pqc.r7ai.xyz/api/probe?host=stellar.org` (returns live `X25519MLKEM768` / `0x11ec` HRR proof)
- `HTTP 200`: `https://r7ai.xyz/orbit/`, `/orbit/api/status`, `/orbit/mcp` (`POST tools/list`), `/flint/`, `/visionpsy/`, `/visionpsy/data.json`, `/mcp` (`POST tools/list`)
- `OPTIONS 204`: both primary and peer `agent-manifest.json` preflights pass cleanly
