// Schéma du catalogue des actions IA (ADR 0013). Les règles de gouvernance sont ici, pas dans la doc :
// un catalogue qui les viole ne se charge pas, donc ne génère rien.
import { z } from "zod";

const ident = /^[a-z][a-z0-9_]*$/;
const token = /^[A-Za-z0-9_.:-]+$/; // valeurs injectées dans des expressions CEL : pas de guillemets ni d'espaces

export const ActionSchema = z
  .object({
    id: z.string().regex(ident, "id : minuscules, chiffres et _ ; commence par une lettre"),
    kind: z.enum(["read", "write", "ui"]),
    server: z.string().regex(ident, "server : identifiant de cible MCP, ou `agent` pour un outil d'UI local"),
    description: z.string().min(1),
    roles: z.array(z.string().regex(token)).default([]),
    confirmation: z.enum(["none", "required"]).default("none"),
    flag: z.string().regex(/^[a-z][a-z0-9_.-]*$/).optional(),
    pii: z.boolean().default(false),
    owner: z.string().min(1),
    status: z.enum(["draft", "active", "deprecated"]).default("active"),
  })
  .strict()
  .superRefine((a, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message: `${a.id} : ${message}` });
    if (a.kind === "write" && a.confirmation !== "required") bad("une écriture exige `confirmation: required`");
    if (a.kind !== "write" && a.confirmation === "required") bad("`confirmation: required` est réservé aux écritures");
    if (a.kind === "ui") {
      if (a.server !== "agent") bad("un outil d'UI est local à l'agent (`server: agent`)");
      if (a.roles.length) bad("un outil d'UI n'a pas de rôle (il ne passe pas par la gateway)");
      if (a.flag) bad("un outil d'UI n'a pas de drapeau");
    } else {
      if (a.server === "agent") bad("`server: agent` est réservé aux outils d'UI");
      if (!a.flag) bad("une action MCP exige un `flag` Unleash");
    }
  });

export const CatalogSchema = z
  .object({ version: z.literal(1), actions: z.array(ActionSchema).min(1) })
  .strict()
  .superRefine((c, ctx) => {
    const seen = new Set<string>();
    for (const a of c.actions) {
      if (seen.has(a.id)) ctx.addIssue({ code: "custom", message: `${a.id} : id en double` });
      seen.add(a.id);
    }
    const flags = c.actions.map((a) => a.flag).filter(Boolean);
    if (new Set(flags).size !== flags.length) ctx.addIssue({ code: "custom", message: "drapeau partagé par plusieurs actions" });
  });

export type Action = z.infer<typeof ActionSchema>;
export type Catalog = z.infer<typeof CatalogSchema>;
