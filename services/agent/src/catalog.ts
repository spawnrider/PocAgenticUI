// Accès au catalogue des actions (généré depuis infra/actions/catalog.yaml, ADR 0013).
import { catalog } from "./generated/catalog.js";

// Type large et explicite : le littéral `as const` généré ne connaît que les valeurs présentes aujourd'hui (pas de `draft`, etc.).
export type CatalogAction = {
  id: string;
  kind: "read" | "write" | "ui";
  server: string;
  roles: readonly string[];
  confirmation: "none" | "required";
  flag: string | null;
  pii: boolean;
  owner: string;
  status: "draft" | "active" | "deprecated";
};
const all: readonly CatalogAction[] = catalog;

export const actionById = (id: string): CatalogAction | undefined => all.find((a) => a.id === id);
// Actions dont l'exécution exige une confirmation utilisateur préalable (toute écriture).
export const writeToolIds: string[] = all.filter((a) => a.confirmation === "required" && a.status !== "draft").map((a) => a.id);
