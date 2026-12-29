// Registers R7 Agentic Trust Mesh local site actions with the browser runtime.
import { MeshData } from "./mesh-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.overviewAction());
    actions.register(SiteActions.vaultAction());
    actions.register(SiteActions.visionPsyAction());
    actions.register(SiteActions.sealReceiptAction());
  }

  static overviewAction() {
    return {
      name: "get_mesh_overview",
      description: "Read the R7 Agentic Trust Mesh topology, internal agents, live MCP server endpoint, cross-origin peer link policy, and cached local evidence status. Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => MeshData.getOverview(),
    };
  }

  static vaultAction() {
    return {
      name: "get_vault_snapshot",
      description: "Fetch live Stellar Protocol 30 Testnet AgentVault status from /orbit/api/status (ledger sequence, balances, caps, ML-DSA-44 PQ guard, 51/51 adversarial suite score, and balance delta proof). Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => MeshData.fetchVaultSnapshot(),
    };
  }

  static visionPsyAction() {
    return {
      name: "inspect_visionpsy_case",
      description: "Query static VisionPsy visual-deception benchmark fixtures from /visionpsy/data.json (28 cases plus the paypa1 homoglyph NCC forensic proof). Clearly labeled as benchmark evidence, NOT a live merchant-specific impersonation scan. Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            maxLength: 120,
            description: "Optional case ID, category, or keyword filter (leave empty for overview).",
          },
        },
        additionalProperties: false,
      },
      execute: (args) => MeshData.inspectVisionPsyCase(args?.query || ""),
    };
  }

  static sealReceiptAction() {
    return {
      name: "seal_trust_receipt",
      description: "Compute an unsigned local Web Crypto SHA-256 digest over a canonical key-sorted receipt binding checked Stellar vault, VisionPsy benchmark, and PQC-Radar peer evidence. Not signed or anchored on-chain unless explicitly submitted externally. The browser asks the visitor to confirm before sealing; cancelling preserves prior read-only check history.",
      effect: "irreversible",
      slyData: {
        reads: ["probe_host"],
        writes: ["receipt_hash"],
      },
      inputSchema: {
        type: "object",
        required: ["scope", "targetHost"],
        additionalProperties: false,
        properties: {
          scope: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Audit scope label (e.g. full-mesh-audit, vault-check, pqc-verification).",
          },
          targetHost: {
            type: "string",
            minLength: 1,
            maxLength: 253,
            description: "Target public hostname covered by this receipt (e.g. cloudflare.com).",
          },
          note: {
            type: "string",
            maxLength: 280,
            description: "Optional short audit note.",
          },
        },
      },
      execute: (args) => MeshData.sealReceipt(args || {}),
    };
  }
}

export const registerActions = SiteActions.registerActions;
