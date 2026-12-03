# ADR 0013 — Catalogue des actions IA « as code »

**Statut :** Acceptée (vérifiée : `make e2e` complet, tests unitaires, dérive détectée ; CI non exécutée)

## Contexte
Une même action IA (`crm_update_email`) était déclarée à 4 ou 5 endroits sans source commune : le serveur MCP, une règle CEL dans la config d'agentgateway, la constante `WRITE_TOOL` de l'agent, la liste des drapeaux du script de seed Unleash, et le prompt système. Ajouter une action obligeait à modifier ces fichiers à la main, et rien ne détectait un oubli. Le registre MCP du POC (`services/registry`) est un stub qui ne décrit que les serveurs, pas les actions.

## Décision
- **`infra/actions/catalog.yaml` est l'unique source de vérité.** Une entrée par action : `id`, `kind` (`read` | `write` | `ui`), `server`, `roles` (l'un suffit), `confirmation`, `flag` Unleash, `pii`, `owner`, `status` (`draft` | `active` | `deprecated`).
- **Le schéma impose la gouvernance** (`packages/actions-catalog/src/schema.ts`, zod) : toute écriture a `confirmation: required` ; seules les écritures peuvent l'avoir ; une action MCP a un drapeau ; un outil d'UI est local à l'agent (`server: agent`, sans rôle ni drapeau) ; ids et drapeaux uniques ; champ inconnu refusé ; rôles restreints à des caractères sûrs car injectés dans des expressions CEL.
- **Tout le reste est généré** (`make catalog`) : règles `mcpAuthorization` de la gateway (depuis `infra/agentgateway/config.base.yaml` + marqueur `#ACTIONS_RULES#` ; `config.yaml` est généré et ne s'édite plus), `infra/actions/flags.txt` lu par `scripts/seed-unleash.sh`, `services/agent/src/generated/catalog.ts` (l'image Docker n'embarque que `services/agent`, donc pas de lecture du YAML à l'exécution) et `docs/specs/02-catalogue-actions.md`.
- **Refus par défaut dans l'agent** : un outil que la gateway expose mais que le catalogue ne connaît pas (ou en `draft`) n'est jamais donné au modèle. Le garde-fou d'écriture (ADR 0006) s'applique à toute action `confirmation: required`, plus à un nom codé en dur.
- **Contrôle de dérive** : `make catalog-check` (statique : fichiers générés à jour, règles du schéma) ; `check --live` (inclus dans `make e2e`) compare `tools/list` de la gateway au catalogue et vérifie que `readOnlyHint` correspond à `kind`. Le workflow `.github/workflows/catalog.yml` lance le contrôle statique sur les PR.
- **Traçabilité** : chaque exécution d'outil MCP pose `action.id`, `action.kind`, `action.owner`, `action.pii` sur le span courant (vérifié : spans `execute_tool …` de Mastra dans Traceway).

## Constats (2026-12-03)
- La config de gateway générée est identique à l'ancienne, à l'en-tête près : la migration ne change aucun comportement.
- `make e2e` passe en entier avec le catalogue (gateway = catalogue ; écriture refusée sans confirmation, acceptée après, non rejouable).
- Dérive détectée : modifier à la main une règle générée, ou retirer la confirmation d'une écriture, fait échouer `check`.
- Le sandbox de dev bloque le socket IPC de `tsx` (`EPERM`) : sans effet dans un terminal normal ou en CI.

## Limites et suites
- `args` de `show_confirm_action` reste le schéma de `crm_update_email` (`id`, `email`) : à généraliser quand une deuxième écriture arrive.
- Le prompt système cite encore `crm_get_customer` pour le flux de lecture ; seules les écritures sont dérivées du catalogue.
- Le champ `owner` vaut `poc-team` (valeur de POC) ; pas de `CODEOWNERS` : les équipes réelles ne sont pas connues. À ajouter sur `infra/actions/` avec la revue sécurité des actions `write` et `pii`.
- Exposition du catalogue par le registre (`GET /v0/actions`) non faite : à la demande. Le format est proche de `tools` et `custom_metadata` du registre ToolHive, donc exportable si ce choix est fait plus tard.
- Le workflow CI n'a pas été exécuté (versions d'actions à confirmer).
- `pii: true` documente le risque sans le traiter : tout usage avec de vraies données passe par le DPO.

## Conséquences
- Ajouter une action = une entrée dans le YAML, `make catalog`, et l'implémentation côté serveur MCP ; le reste suit ou échoue visiblement.
- Un fichier généré ne s'édite plus à la main : toute modification passe par le catalogue ou `config.base.yaml`.
