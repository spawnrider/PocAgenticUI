<!-- GÉNÉRÉ par `make catalog` depuis infra/actions/catalog.yaml — NE PAS ÉDITER (ADR 0013). -->
# 02 — Catalogue des actions IA

Source de vérité : `infra/actions/catalog.yaml`. Ce tableau, les règles de la gateway, les drapeaux Unleash et le catalogue embarqué dans l'agent en sont générés ; `make catalog-check` échoue au moindre écart.

| Action | Type | Serveur | Rôles | Confirmation | Drapeau | PII | Propriétaire | Statut |
|---|---|---|---|---|---|---|---|---|
| `crm_get_customer` | read | crm | — | none | `agent.tool.crm_get_customer` | oui | poc-team | active |
| `crm_update_email` | write | crm | `crm-writer` | required | `agent.tool.crm_update_email` | oui | poc-team | active |
| `show_customer_card` | ui | agent | — | none | — | oui | poc-team | active |
| `show_confirm_action` | ui | agent | — | none | — | non | poc-team | active |

## Description
- `crm_get_customer` : Retourne la fiche d'un client
- `crm_update_email` : Modifie l'e-mail d'un client (écriture)
- `show_customer_card` : Affiche la fiche d'un client (surface CustomerCard)
- `show_confirm_action` : Demande une confirmation avant une écriture (surface ConfirmAction)

## Règles
- `read`/`write` : actions MCP, exposées par agentgateway (règle CEL générée) ; `ui` : outils locaux de l'agent, hors gateway.
- Toute écriture a `confirmation: required` (surface `ConfirmAction` + garde-fou serveur, ADR 0006).
- `draft` : non exposée ; `deprecated` : encore exposée, à retirer. Une action absente du catalogue n'est pas exposée au modèle (refus par défaut).
- `pii: oui` : l'action manipule des données personnelles (à valider avec le DPO avant un usage hors POC).
