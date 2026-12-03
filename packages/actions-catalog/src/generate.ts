// Générateurs : chacun prend le catalogue et renvoie le contenu EXACT d'un fichier (déterministe, comparé tel quel par `check`).
import type { Action } from "./schema.js";

export const RULES_MARKER = "#ACTIONS_RULES#";
const exposed = (a: Action) => a.kind !== "ui" && a.status !== "draft"; // draft : jamais exposée par la gateway

// Une règle CEL par action MCP. Plusieurs rôles : l'un d'eux suffit.
export function gatewayRules(actions: Action[]): string[] {
  return actions.filter(exposed).map((a) => {
    const cond = [`mcp.tool.name == "${a.id}"`];
    if (a.roles.length === 1) cond.push(`"${a.roles[0]}" in jwt.roles`);
    else if (a.roles.length > 1) cond.push(`(${a.roles.map((r) => `"${r}" in jwt.roles`).join(" || ")})`);
    return cond.join(" && ");
  });
}

export function renderGatewayConfig(base: string, actions: Action[]): string {
  const lines = base.split("\n");
  const i = lines.findIndex((l) => l.trim() === RULES_MARKER);
  if (i < 0) throw new Error(`marqueur ${RULES_MARKER} introuvable dans config.base.yaml`);
  const indent = lines[i]!.match(/^\s*/)![0];
  lines.splice(i, 1, ...gatewayRules(actions).map((r) => `${indent}- '${r}'`));
  return "# GÉNÉRÉ par `make catalog` depuis config.base.yaml + infra/actions/catalog.yaml — NE PAS ÉDITER (ADR 0013).\n" + lines.join("\n");
}

// Drapeaux Unleash des actions (un par ligne) : lu par scripts/seed-unleash.sh.
export function renderFlags(actions: Action[]): string {
  return actions.filter((a) => a.flag && a.status !== "draft").map((a) => a.flag).join("\n") + "\n";
}

// Catalogue embarqué dans l'agent (l'image Docker n'embarque que services/agent, donc pas de lecture du YAML à l'exécution).
export function renderAgentCatalog(actions: Action[]): string {
  const rows = actions.map(({ id, kind, server, roles, confirmation, flag, pii, owner, status }) => ({ id, kind, server, roles, confirmation, flag: flag ?? null, pii, owner, status }));
  return (
    "// GÉNÉRÉ par `make catalog` depuis infra/actions/catalog.yaml — NE PAS ÉDITER (ADR 0013).\n" +
    `export const catalog = ${JSON.stringify(rows, null, 2)} as const;\n`
  );
}

const cell = (s: string) => s.replace(/\|/g, "\\|");
export function renderDocs(actions: Action[]): string {
  const head = "| Action | Type | Serveur | Rôles | Confirmation | Drapeau | PII | Propriétaire | Statut |\n|---|---|---|---|---|---|---|---|---|";
  const rows = actions.map((a) =>
    `| \`${a.id}\` | ${a.kind} | ${a.server} | ${a.roles.map((r) => `\`${r}\``).join(", ") || "—"} | ${a.confirmation} | ${a.flag ? `\`${a.flag}\`` : "—"} | ${a.pii ? "oui" : "non"} | ${cell(a.owner)} | ${a.status} |`,
  );
  const details = actions.map((a) => `- \`${a.id}\` : ${cell(a.description)}`);
  return [
    "<!-- GÉNÉRÉ par `make catalog` depuis infra/actions/catalog.yaml — NE PAS ÉDITER (ADR 0013). -->",
    "# 02 — Catalogue des actions IA",
    "",
    "Source de vérité : `infra/actions/catalog.yaml`. Ce tableau, les règles de la gateway, les drapeaux Unleash et le catalogue embarqué dans l'agent en sont générés ; `make catalog-check` échoue au moindre écart.",
    "",
    head,
    ...rows,
    "",
    "## Description",
    ...details,
    "",
    "## Règles",
    "- `read`/`write` : actions MCP, exposées par agentgateway (règle CEL générée) ; `ui` : outils locaux de l'agent, hors gateway.",
    "- Toute écriture a `confirmation: required` (surface `ConfirmAction` + garde-fou serveur, ADR 0006).",
    "- `draft` : non exposée ; `deprecated` : encore exposée, à retirer. Une action absente du catalogue n'est pas exposée au modèle (refus par défaut).",
    "- `pii: oui` : l'action manipule des données personnelles (à valider avec le DPO avant un usage hors POC).",
    "",
  ].join("\n");
}
