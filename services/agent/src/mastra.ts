// Instance Mastra partagée, uniquement pour l'observabilité (ADR 0012) : l'agent est reconstruit à chaque requête
// (outils et jeton propres à l'utilisateur) et n'est donc pas déclaré dans `new Mastra({ agents })`.
// OtelBridge crée de vrais spans OpenTelemetry (gen_ai.* : appels LLM, outils) dans le SDK de src/otel.ts : ils sont
// rattachés au span HTTP en cours et exportés avec le reste vers Traceway (même trace_id). Inactif sans OTEL_EXPORTER_OTLP_ENDPOINT.
// Le contenu (messages, arguments d'outils) est retiré à l'export par RedactingTraceExporter (src/otel.ts) : un
// `spanOutputProcessors` Mastra n'agit pas sur les attributs posés par la bridge (vérifié).
import { Mastra } from "@mastra/core/mastra";
import { Observability } from "@mastra/observability";
import { OtelBridge } from "@mastra/otel-bridge";

export const mastra: Mastra | undefined = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
  ? new Mastra({
      observability: new Observability({
        configs: { default: { serviceName: process.env.OTEL_SERVICE_NAME ?? "agent", bridge: new OtelBridge() } },
      }),
    })
  : undefined;
