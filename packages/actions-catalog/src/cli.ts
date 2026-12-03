// CLI du catalogue des actions : `generate` | `check` | `check --live`  (ADR 0013).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { CatalogSchema, type Action } from "./schema.js";
import { renderAgentCatalog, renderDocs, renderFlags, renderGatewayConfig } from "./generate.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const p = (...s: string[]) => join(ROOT, ...s);
const read = (f: string) => readFileSync(f, "utf8");

function load(): Action[] {
  const r = CatalogSchema.safeParse(parse(read(p("infra/actions/catalog.yaml"))));
  if (!r.success) {
    console.error("FAIL catalogue invalide :");
    for (const i of r.error.issues) console.error(`  - ${i.path.join(".") || "(racine)"} : ${i.message}`);
    process.exit(1);
  }
  return r.data.actions;
}

// Fichiers générés : chemin → contenu attendu.
function outputs(actions: Action[]): Record<string, string> {
  return {
    "infra/agentgateway/config.yaml": renderGatewayConfig(read(p("infra/agentgateway/config.base.yaml")), actions),
    "infra/actions/flags.txt": renderFlags(actions),
    "services/agent/src/generated/catalog.ts": renderAgentCatalog(actions),
    "docs/specs/02-catalogue-actions.md": renderDocs(actions),
  };
}

function generate() {
  for (const [f, content] of Object.entries(outputs(load()))) {
    mkdirSync(dirname(p(f)), { recursive: true });
    writeFileSync(p(f), content);
    console.log(`écrit  ${f}`);
  }
}

let failures = 0;
const check = (label: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}${!ok && extra ? `  ${extra}` : ""}`);
  if (!ok) failures++;
};

function checkStatic(actions: Action[]) {
  check(`catalogue valide (${actions.length} actions)`, true);
  for (const [f, expected] of Object.entries(outputs(actions))) {
    let actual = "";
    try { actual = read(p(f)); } catch { /* absent */ }
    check(`${f} à jour`, actual === expected, "→ lancer `make catalog`");
  }
}

// Compare avec la gateway en marche : mêmes outils que le catalogue, annotations MCP cohérentes avec `kind`.
async function checkLive(actions: Action[]) {
  const GW = process.env.GW ?? "http://localhost:3000/mcp";
  const KC = process.env.KC ?? "http://localhost:8081/realms/poc/protocol/openid-connect/token";
  const tok = (await (await fetch(KC, { method: "POST", body: new URLSearchParams({ client_id: "poc-cli", grant_type: "password", username: "alice", password: "alice" }) })).json()) as { access_token?: string };
  if (!tok.access_token) return check("jeton Keycloak (alice)", false);
  const call = async (body: unknown, sid?: string) => {
    const r = await fetch(GW, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${tok.access_token}`, ...(sid ? { "mcp-session-id": sid } : {}) } });
    const text = await r.text();
    const data = text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).pop() ?? text;
    return { sid: r.headers.get("mcp-session-id") ?? undefined, json: data ? JSON.parse(data) : {} };
  };
  const init = await call({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "catalog-check", version: "0" } } });
  await call({ jsonrpc: "2.0", method: "notifications/initialized" }, init.sid);
  const listed = (await call({ jsonrpc: "2.0", id: 1, method: "tools/list" }, init.sid)).json.result?.tools as { name: string; annotations?: { readOnlyHint?: boolean } }[] | undefined;
  if (!listed) return check("tools/list via la gateway", false);

  // alice a tous les rôles : elle doit voir exactement les actions MCP exposées.
  const expected = actions.filter((a) => a.kind !== "ui" && a.status !== "draft");
  const names = listed.map((t) => t.name).sort();
  const want = expected.map((a) => a.id).sort();
  check("tools/list de la gateway = actions MCP du catalogue", JSON.stringify(names) === JSON.stringify(want), `gateway=[${names}] catalogue=[${want}]`);
  for (const t of listed) {
    const a = expected.find((x) => x.id === t.name);
    if (a) check(`${t.name} : readOnlyHint cohérent avec kind=${a.kind}`, (t.annotations?.readOnlyHint === true) === (a.kind === "read"), `annotations=${JSON.stringify(t.annotations)}`);
  }
}

const [cmd, flag] = process.argv.slice(2);
if (cmd === "generate") generate();
else if (cmd === "check") {
  const actions = load();
  checkStatic(actions);
  if (flag === "--live") await checkLive(actions);
  if (failures) { console.error(`${failures} écart(s)`); process.exit(1); }
} else { console.error("usage : cli.ts generate | check [--live]"); process.exit(2); }
