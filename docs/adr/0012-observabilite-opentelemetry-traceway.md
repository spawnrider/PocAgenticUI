# ADR 0012 — Observabilité de bout en bout : OpenTelemetry vers Traceway

**Statut :** Acceptée (chaîne serveur vérifiée ; partie navigateur et Next.js à vérifier dans un navigateur)

## Contexte
On veut suivre une action de l'UI jusqu'aux back-ends (web → agent → agentgateway → MCP). Traceway (MIT, https://tracewayapp.com) est un backend d'observabilité natif OpenTelemetry, auto-hébergeable. Il ne reçoit l'OTLP qu'en **HTTP** (`/api/otel/v1/traces`, pas de gRPC), avec un jeton `Authorization: Bearer` par projet. Son CORS n'est pas documenté.

## Décision
- **Traceway** : un conteneur `ghcr.io/tracewayapp/traceway:sqlite` (seul tag publié en arm64 ; les autres sont amd64 uniquement), UI sur `http://localhost:8088`. Organisation, utilisateur et projet sont pré-créés par `BOOTSTRAP_FILE` (`infra/traceway/bootstrap.yaml`, valeurs de dev) : pas d'étape manuelle.
- **Pas de Collector** : bff, agent et mcp-crm exportent en OTLP/HTTP directement (variables standard `OTEL_*`). Chaque service charge `src/otel.ts` via `tsx --import` ; inactif sans `OTEL_EXPORTER_OTLP_ENDPOINT`. Le fichier est dupliqué par service (chaque image Docker n'embarque que son service).
- **Instrumentations** : HTTP, Express (sans les spans de middlewares), undici (`fetch` sortant), `pg` (agent, sans valeurs de paramètres), `ioredis` (bff).
- **Propagation** : W3C `traceparent` de bout en bout. agentgateway (`frontendPolicies.tracing`, `protocol: http`, `randomSampling: true`) continue la trace et exporte ses propres spans MCP.
- **Navigateur** : OpenTelemetry JS (`@opentelemetry/sdk-trace` + `instrumentation-fetch`, sans zone.js). Les spans partent vers `/api/otel/v1/traces`, un **proxy Next.js** qui ajoute le jeton côté serveur, exige une session et borne la taille. Le jeton n'est jamais dans le bundle, et le CORS de Traceway n'est pas nécessaire. Le SDK navigateur dédié de Traceway (`@tracewayapp/frontend`) n'est pas retenu : son endpoint n'est pas documenté et son jeton est public par conception.
- **Next.js serveur** : `apps/web/instrumentation.ts` (hook officiel) ajoute l'export OTLP et le suivi des `fetch` (agent AG-UI, Keycloak) aux spans que Next émet déjà.
- **Données personnelles** : aucun corps de requête, aucun argument d'outil ni paramètre SQL n'est capturé. Rétention Traceway : 7 jours (`SQLITE_RETENTION_DAYS`). Les traces contiennent des identifiants techniques (chemins, ids) ; tout usage au-delà du POC avec de vraies données doit passer par le DPO (RGPD).

## Constats (2026-12-02)
- Trace distribuée vérifiée dans Traceway : `agent → agentgateway → mcp-crm` partagent un `trace_id`, parents corrects (`server/discover`, `initialize`, … côté gateway).
- Le format `Authorization=Bearer <jeton>` (avec espace) dans `OTEL_EXPORTER_OTLP_HEADERS` est accepté par l'exporteur Node.
- agentgateway : tracing documenté sous `frontendPolicies.tracing` ; protocole `grpc` et échantillonnage désactivé par défaut ; pas d'interpolation d'environnement documentée, donc le jeton de dev est dans `infra/agentgateway/config.yaml`.
- `@opentelemetry/sdk-trace-web` est déprécié au profit de `@opentelemetry/sdk-trace` (aligné sur `@opentelemetry/api` 1.10 comme `sdk-node` ; l'ancien paquet plafonne l'API à < 1.10 et force un `overrides`).
- `@opentelemetry/sdk-trace@3.1.1` déclare `node >= 22.15` (poste de dev en 22.14 : simple avertissement `EBADENGINE`).

## Non couvert (suites possibles)
Spans LLM/outils de Mastra (`gen_ai.*`, que Traceway affiche en « AI Trace »), Keycloak et Strapi, le service `registry` (stub), l'app Flutter, métriques et logs OTLP, jeton Traceway hors dépôt (secret) pour un usage réel.

## Conséquences
- Un composant de plus (Traceway), léger ; trois fichiers `otel.ts` à garder alignés.
- Les clients (navigateur, mobile) n'ont jamais d'accès direct à Traceway.
