# 01 — Contrats entre composants

## A. Catalogue de composants (design-catalog)
Source de vérité : `packages/design-catalog/catalog.schema.json`, `catalogId = "poc/design-catalog/v1"`.
Composants : `Text{text}`, `Banner{title,body}`, `CustomerCard{name,email,tier}`, `ConfirmAction{summary,confirmLabel,cancelLabel}`.
Tout ajout = schéma + implémentation web + implémentation Flutter + test, dans le même commit.
**Écart** : types TS/Dart non générés depuis le schéma (implémentations écrites à la main, tests des deux côtés).

## B. Messages A2UI v0.9 (BFF et agent) — VÉRIFIÉ contre @a2ui/react 0.15
Forme :
```json
[
 {"version":"v0.9","createSurface":{"surfaceId":"home","catalogId":"poc/design-catalog/v1"}},
 {"version":"v0.9","updateComponents":{"surfaceId":"home","components":[{"id":"root","component":"Column","children":["s0"]},{"id":"s0","component":"Banner","title":"…","body":"…"}]}}
]
```
Chaîne de version `"v0.9"` ; liaisons `{path:'/x'}` ; `Column`/`Text` sont réimplémentés dans le catalogue custom (apps/web/lib/catalog.tsx) car le catalogue de base est en Custom Elements. `ConfirmAction` porte en plus un `actionId` (corrélation avec le garde-fou serveur).

## C. Contrat BFF
- `GET /screens/:slug?userId=` → tableau de messages A2UI (voir B). 404 si écran inconnu. Sections avec `flagKey` omises si le flag est désactivé pour l'utilisateur.
- `GET /healthz` → 200.
- Cache Redis 30 s par slug (la clé ne doit pas dépendre de l'utilisateur ; le filtrage par flag se fait **après** le cache).

## D. Contrat Strapi
Type `screen` : `slug` (uid), `title`, `sections` (zone dynamique : `sections.banner{title,body,flagKey}`, `sections.text{text,flagKey}`).
Accès via token API en lecture seule (`Authorization: Bearer`). `populate` doit renvoyer le `__component` de chaque section (VÉRIFIÉ : `populate[sections][populate]=*` renvoie `__component` et les champs).

## E. Contrat MCP (mcp-crm)
Transport Streamable HTTP sans session, endpoint `POST /mcp`.
| Outil | Entrée | Sortie | Écriture |
|---|---|---|---|
| `crm_get_customer` | `id` | JSON client ou `null` | non |
| `crm_update_email` | `id`, `email` | JSON client mis à jour | **oui** |
Le serveur ne fait **aucune** authentification : tout passe par la gateway.

## F. Contrat agentgateway
- Entrée `:3000/mcp`. Fédère les cibles MCP (préfixage des outils si plusieurs cibles).
- `mcpAuthentication` : JWT Keycloak, audience `agentgateway`.
- `mcpAuthorization` (CEL) : `crm_get_customer` autorisé à tout jeton valide ; `crm_update_email` exige le rôle `crm-writer`.
- Exposer les métadonnées de ressource protégée (RFC 9728).
VÉRIFIÉ avec l'image `v1.7.0` (config acceptée telle quelle ; sessions MCP obligatoires : `initialize` puis `Mcp-Session-Id`). L'issuer du jeton est `http://localhost:8081/realms/poc` (KC_HOSTNAME fixe) ; le JWKS est lu via `keycloak:8081`. Rôles lus dans le claim `roles`.

## G. Contrat agent
- Agent Mastra `assistant`. Outils = outils MCP de la gateway + `show_confirm_action`.
- AG-UI : `POST /ag-ui/assistant` (SSE), `Authorization: Bearer <jeton utilisateur, aud=agent-service>`. Utilisé par le web (via le runtime CopilotKit v2 `/api/copilotkit`) et par Flutter.
- A2A : non implémenté.
- Surfaces : outils `show_customer_card` et `show_confirm_action`, résultat `{a2ui:[…]}` rendu par les fronts (hook `useRenderTool`).
- Décision utilisateur : message `CONFIRM:<actionId>` / `CANCEL:<actionId>` ; le serveur l'enregistre (`pending_actions`) ; `crm_update_email` est refusé sauf action confirmée pour exactement ces arguments, une seule fois.
- Règle de sécurité : aucun appel à un outil mutateur sans confirmation explicite préalable dans la même conversation.
- Propagation d'identité : jeton utilisateur → token exchange Keycloak → gateway. Interdit : jeton de service partagé en production.

## H. Feature flags (Unleash)
Convention de nommage : `screen.<slug>.<section>`, `agent.enabled`, `agent.tool.<nom>`.
Le BFF utilise le token **client** ; les fronts n'accèdent pas directement à Unleash dans le POC (le BFF filtre). Flutter/web peuvent ensuite utiliser l'API Frontend (token frontend) — hors périmètre initial.
Unleash Edge OSS est en fin de vie fin 2026 : ne pas l'utiliser.

## I. Identité (Keycloak, realm `poc`)
Clients : `web-app` (public, PKCE S256), `mobile-app` (public, PKCE), `agentgateway` (bearer-only). Rôles : `crm-reader`, `crm-writer`. Utilisateur de test : `alice`.
Client `agent-service` (confidentiel, secret de dev) : standard token exchange activé. Prérequis VÉRIFIÉ : l'audience cible n'est accordée que si l'utilisateur a un rôle client sur `agentgateway` (rôle `access`). `web-app`/`mobile-app` ajoutent l'audience `agent-service`. Client `poc-cli` (password grant) réservé aux scripts de test. Utilisateurs : `alice` (reader+writer), `bob` (reader).

## J. Observabilité (OpenTelemetry → Traceway) — ADR 0012
- **Export** : OTLP/**HTTP** protobuf vers `http://traceway/api/otel` (pas de gRPC), en-tête `Authorization: Bearer <jeton projet>`. Variables standard : `OTEL_SERVICE_NAME`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` (valeur avec espace acceptée), `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf`. Sans endpoint, l'instrumentation est inactive.
- **Signaux** : traces, **métriques** (`/v1/metrics`, export toutes les `OTEL_METRIC_EXPORT_INTERVAL` ms) et **logs** (`/v1/logs`) pour web (serveur), bff, agent, mcp-crm, strapi. `console.*` est doublé vers OTLP (sortie standard inchangée) : ne jamais y écrire de donnée personnelle ni de secret. agentgateway : traces + logs d'accès. Keycloak 26.4 : traces seulement. Unleash, Redis, PostgreSQL : pas d'export OTLP natif (non couverts). Navigateur : traces seulement.
- **Mastra (agent)** : spans `invoke_agent`, `chat <modèle>`, `execute_tool <outil>` créés par `OtelBridge` (`services/agent/src/mastra.ts`) dans la trace HTTP en cours. Ces spans portent par défaut messages, réponses du modèle et arguments/résultats d'outils (constaté : données client en clair) : `RedactingTraceExporter` (`services/agent/src/otel.ts`) les retire à l'export ; `OTEL_CAPTURE_CONTENT=true` les rétablit (débogage, données factices uniquement).
- **Noms de service** : `web-browser`, `web`, `bff`, `agent`, `agentgateway`, `mcp-crm`, `strapi`, `keycloak`.
- **Propagation** : W3C `traceparent` sur chaque saut. Navigateur → `/api/copilotkit` (même origine) et BFF (autre origine : `propagateTraceHeaderCorsUrls`, le BFF accepte l'en-tête via `cors()`). `web` → agent via `fetch` (undici), agent → gateway → mcp-crm via HTTP.
- **Navigateur** : jamais d'accès direct à Traceway. Les spans partent vers `POST /api/otel/v1/traces` (proxy Next.js : session requise, 1 Mo max, jeton ajouté côté serveur).
- **agentgateway** : `frontendPolicies.tracing` (`host: traceway:80`, `protocol: http`, `path: /api/otel/v1/traces`, `randomSampling: true`). Spans MCP : `server/discover`, `initialize`, `tools/call …`.
- **Données personnelles** : pas de corps de requête, d'arguments d'outils ni de paramètres SQL dans les spans. Rétention Traceway 7 jours.
- **Traceway** : image `ghcr.io/tracewayapp/traceway:sqlite` (arm64), UI `http://localhost:8088`, pré-configuré par `infra/traceway/bootstrap.yaml` (connexion de dev : `admin@example.com` / `traceway-dev`).
VÉRIFIÉ : trace `agent → agentgateway → mcp-crm` d'un seul `trace_id` dans la base de Traceway. VÉRIFIÉ dans la stack complète (base Traceway) : spans de agent, bff, mcp-crm, agentgateway, keycloak, strapi ; métriques et logs des services Node et logs d'accès agentgateway ; `ai_traces` Mastra sans contenu. NON VÉRIFIÉ : `web-browser` et `web` (Next.js).

## K. Catalogue des actions IA — ADR 0013
- **Source unique** : `infra/actions/catalog.yaml` (schéma : `packages/actions-catalog/src/schema.ts`). Vue générée : `docs/specs/02-catalogue-actions.md`.
- **Champs d'une action** : `id`, `kind` (`read` | `write` | `ui`), `server` (cible MCP de la gateway, ou `agent` pour un outil d'UI), `roles` (l'un d'eux suffit), `confirmation` (`required` obligatoire pour toute écriture), `flag` Unleash (obligatoire pour une action MCP), `pii`, `owner`, `status` (`draft` non exposée | `active` | `deprecated` encore exposée).
- **Généré, ne pas éditer** : `infra/agentgateway/config.yaml` (depuis `config.base.yaml`, marqueur `#ACTIONS_RULES#`), `infra/actions/flags.txt`, `services/agent/src/generated/catalog.ts`, `docs/specs/02-catalogue-actions.md`. `make catalog` régénère.
- **Contrat agent** : un outil MCP absent du catalogue, ou en `draft`, n'est jamais exposé au modèle ; le drapeau de chaque action est celui du catalogue ; toute action `confirmation: required` passe par le garde-fou serveur (§G). Chaque exécution d'outil pose `action.id`, `action.kind`, `action.owner`, `action.pii` sur le span courant (§J).
- **Contrôles** : `make catalog-check` (statique, aussi en CI), `check --live` dans `make e2e` (`tools/list` de la gateway = catalogue, `readOnlyHint` cohérent avec `kind`).
VÉRIFIÉ : `make e2e` complet, 12 tests unitaires, dérive et violation de gouvernance détectées. NON VÉRIFIÉ : workflow CI.
