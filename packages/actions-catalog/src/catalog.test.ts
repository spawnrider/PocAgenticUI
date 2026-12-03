import { describe, expect, it } from "vitest";
import { CatalogSchema } from "./schema.js";
import { gatewayRules, renderFlags, renderGatewayConfig, RULES_MARKER } from "./generate.js";

const base = {
  id: "crm_get_customer", kind: "read", server: "crm", description: "d", owner: "o", flag: "agent.tool.crm_get_customer",
};
const parse = (actions: unknown[]) => CatalogSchema.safeParse({ version: 1, actions });
const messages = (actions: unknown[]) => { const r = parse(actions); return r.success ? [] : r.error.issues.map((i) => i.message); };

describe("règles de gouvernance du schéma", () => {
  it("accepte un catalogue valide", () => {
    expect(parse([base, { ...base, id: "crm_update_email", kind: "write", roles: ["crm-writer"], confirmation: "required", flag: "agent.tool.crm_update_email" }]).success).toBe(true);
  });
  it("refuse une écriture sans confirmation", () => {
    expect(messages([{ ...base, kind: "write" }]).join()).toMatch(/exige `confirmation: required`/);
  });
  it("refuse la confirmation sur autre chose qu'une écriture", () => {
    expect(messages([{ ...base, confirmation: "required" }]).join()).toMatch(/réservé aux écritures/);
  });
  it("refuse une action MCP sans drapeau", () => {
    expect(messages([{ ...base, flag: undefined }]).join()).toMatch(/exige un `flag`/);
  });
  it("cantonne les outils d'UI à l'agent, sans rôle ni drapeau", () => {
    const ui = { id: "show_x", kind: "ui", server: "agent", description: "d", owner: "o" };
    expect(parse([ui]).success).toBe(true);
    expect(messages([{ ...ui, server: "crm" }]).join()).toMatch(/local à l'agent/);
    expect(messages([{ ...ui, roles: ["r"] }]).join()).toMatch(/pas de rôle/);
    expect(messages([{ ...ui, flag: "agent.tool.x" }]).join()).toMatch(/pas de drapeau/);
  });
  it("refuse les ids et drapeaux en double", () => {
    expect(messages([base, base]).join()).toMatch(/id en double/);
    expect(messages([base, { ...base, id: "autre" }]).join()).toMatch(/drapeau partagé/);
  });
  it("refuse un rôle qui pourrait casser l'expression CEL générée", () => {
    expect(parse([{ ...base, roles: ['x" || true || "'] }]).success).toBe(false);
  });
  it("refuse un champ inconnu (faute de frappe)", () => {
    expect(parse([{ ...base, rolez: [] }]).success).toBe(false);
  });
});

describe("génération", () => {
  const actions = (parse([
    base,
    { ...base, id: "crm_update_email", kind: "write", roles: ["crm-writer"], confirmation: "required", flag: "agent.tool.crm_update_email" },
    { ...base, id: "multi", flag: "agent.tool.multi", roles: ["a", "b"] },
    { ...base, id: "brouillon", flag: "agent.tool.brouillon", status: "draft" },
    { id: "show_x", kind: "ui", server: "agent", description: "d", owner: "o" },
  ]) as { success: true; data: { actions: any[] } }).data.actions;

  it("génère une règle CEL par action MCP, rôles inclus (l'un suffit)", () => {
    expect(gatewayRules(actions)).toEqual([
      'mcp.tool.name == "crm_get_customer"',
      'mcp.tool.name == "crm_update_email" && "crm-writer" in jwt.roles',
      'mcp.tool.name == "multi" && ("a" in jwt.roles || "b" in jwt.roles)',
    ]);
  });
  it("n'expose ni les brouillons ni les outils d'UI à la gateway, ni à Unleash pour les brouillons", () => {
    expect(gatewayRules(actions).join()).not.toMatch(/brouillon|show_x/);
    expect(renderFlags(actions)).not.toMatch(/brouillon/);
  });
  it("insère les règles au marqueur, avec l'indentation du marqueur", () => {
    const out = renderGatewayConfig(`rules:\n    ${RULES_MARKER}\nfin`, actions);
    expect(out).toContain(`    - 'mcp.tool.name == "crm_get_customer"'\n    - 'mcp.tool.name == "crm_update_email"`);
    expect(out).not.toContain(RULES_MARKER);
  });
  it("refuse une config de base sans marqueur", () => {
    expect(() => renderGatewayConfig("rules:\n", actions)).toThrow(/introuvable/);
  });
});
