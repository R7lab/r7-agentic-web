// Public read-only TLS 1.3 ML-KEM probe action shared across the Open Agentic Web.
import { PqcData } from "../pqc-data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.probeAction());
  }

  static probeAction() {
    return {
      name: "probe_tls_pqc",
      description: "Run a live raw TLS 1.3 ML-KEM hybrid wire probe (X25519MLKEM768, SecP256r1MLKEM768, MLKEM768/1024) and leaf certificate agility check on a public hostname via pqc.r7ai.xyz/api/probe. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        required: ["host"],
        additionalProperties: false,
        properties: {
          host: {
            type: "string",
            minLength: 3,
            maxLength: 253,
            description: "Public DNS hostname to probe (e.g. cloudflare.com, stellar.org).",
          },
        },
      },
      execute: (args) => PqcData.probeHost(args.host),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
