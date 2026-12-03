# Architecture Decision Records

Décisions d'architecture du POC, au format Contexte / Décision / Conséquences. Le statut « Acceptée » signifie « appliquée dans le code actuel ». Les détails techniques sont dans `docs/specs/`.

| # | Titre | Statut |
|---|---|---|
| [0001](0001-typescript-cote-serveur.md) | TypeScript côté serveur, standards ouverts | Acceptée |
| [0002](0002-a2ui-v0-9-catalogue-custom.md) | A2UI v0.9 avec catalogue custom | Acceptée |
| [0003](0003-ag-ui-transport-agent-ui.md) | AG-UI comme transport agent ↔ UI | Acceptée |
| [0004](0004-agent-mastra-express-par-requete.md) | Agent Mastra servi par un Express maison, construit par requête | Acceptée |
| [0005](0005-agentgateway-token-exchange.md) | agentgateway + Keycloak token exchange pour l'accès MCP | Acceptée |
| [0006](0006-garde-fou-ecriture-cote-serveur.md) | Garde-fou d'écriture côté serveur (`pending_actions`) | Acceptée |
| [0007](0007-sdui-strapi-bff-unleash.md) | SDUI : Strapi + BFF, flags Unleash indépendants | Acceptée |
| [0008](0008-copilotkit-v2-runtime.md) | CopilotKit : runtime v2 et `useRenderTool` | Acceptée |
| [0009](0009-llm-simule-pour-les-tests.md) | LLM simulé (`AGENT_MODEL=mock`) pour les tests | Acceptée |
| [0010](0010-mcp-apps-non-retenu.md) | MCP Apps non retenu pour l'UI | Acceptée |
| [0011](0011-llm-local-ollama.md) | LLM local via Ollama (`AGENT_MODEL=ollama/...`) | Acceptée |
| [0012](0012-observabilite-opentelemetry-traceway.md) | Observabilité OpenTelemetry de bout en bout vers Traceway | Acceptée |
| [0013](0013-catalogue-actions-ia-as-code.md) | Catalogue des actions IA « as code » (source unique, génération, contrôle de dérive) | Acceptée |
