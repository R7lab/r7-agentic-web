// Public read-only actions shared by R7 Agentic Trust Mesh through its action bridge.
import { MeshData } from "../mesh-data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.overviewAction());
    actions.register(BridgeActions.vaultAction());
  }

  static overviewAction() {
    return {
      name: "get_mesh_overview",
      description: "Read public R7 Agentic Trust Mesh metadata, endpoints, MCP server info, and linked peer topology. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
      description: "Read the live public Stellar Protocol 30 Testnet AgentVault snapshot (ledger, caps, PQ guard, suite score, balance proof). Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => MeshData.fetchVaultSnapshot(),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
