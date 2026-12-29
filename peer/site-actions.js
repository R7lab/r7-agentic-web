// Registers PQC-Radar peer site actions with the browser runtime.
import { PqcData } from "./pqc-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.probeAction());
    actions.register(SiteActions.compareAction());
    actions.register(SiteActions.exportDossierAction());
  }

  static probeAction() {
    return {
      name: "probe_tls_pqc",
      description: "Run a live raw TLS 1.3 ML-KEM hybrid wire probe (X25519MLKEM768, SecP256r1MLKEM768, MLKEM768, MLKEM1024) and leaf certificate agility check on a public DNS hostname via /api/probe. Read-only.",
      effect: "read",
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
      execute: (args) => PqcData.probeHost(args?.host),
    };
  }

  static compareAction() {
    return {
      name: "compare_pqc_hosts",
      description: "Run two live TLS 1.3 ML-KEM hybrid probes in parallel and return their post-quantum readiness delta. Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        required: ["hostA", "hostB"],
        additionalProperties: false,
        properties: {
          hostA: {
            type: "string",
            minLength: 3,
            maxLength: 253,
            description: "First public hostname.",
          },
          hostB: {
            type: "string",
            minLength: 3,
            maxLength: 253,
            description: "Second public hostname.",
          },
        },
      },
      execute: (args) => PqcData.compareHosts(args?.hostA, args?.hostB),
    };
  }

  static exportDossierAction() {
    return {
      name: "export_pqc_dossier",
      description: "Seal a local tamper-evident SHA-256 PQC audit dossier in the browser tab. The browser asks the visitor to confirm first. Nothing leaves this tab.",
      effect: "irreversible",
      slyData: {
        reads: ["probe_host"],
        writes: ["receipt_hash"],
      },
      inputSchema: {
        type: "object",
        required: ["host", "label"],
        additionalProperties: false,
        properties: {
          host: {
            type: "string",
            minLength: 1,
            maxLength: 253,
            description: "Hostname covered by the PQC audit dossier.",
          },
          label: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Short label for the sealed dossier.",
          },
        },
      },
      execute: (args) => PqcData.exportDossier(args || {}),
    };
  }
}

export const registerActions = SiteActions.registerActions;
