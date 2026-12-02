// Initialisation OpenTelemetry — chargé AVANT l'application : `tsx --import ./src/otel.ts src/server.ts`.
// Inactif tant que OTEL_EXPORTER_OTLP_ENDPOINT n'est pas défini (tests, dev local sans Traceway).
// Config 100 % par variables d'environnement standard : OTEL_SERVICE_NAME, OTEL_EXPORTER_OTLP_ENDPOINT
// (ex. http://traceway/api/otel — Traceway ne parle qu'OTLP/HTTP), OTEL_EXPORTER_OTLP_HEADERS ("Authorization=Bearer …").
// Même fichier dans services/{agent,bff,mcp-crm} (seule l'instrumentation de base de données diffère) : chaque image n'embarque que son service (ADR 0012).
import { register } from "node:module";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { ExpressInstrumentation, ExpressLayerType } from "@opentelemetry/instrumentation-express";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  // Hook ESM : nécessaire pour instrumenter les modules importés en ESM (Node ≥ 20).
  register("@opentelemetry/instrumentation/hook.mjs", import.meta.url);

  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? "unknown-service",
    traceExporter: new OTLPTraceExporter(), // lit OTEL_EXPORTER_OTLP_ENDPOINT/HEADERS, ajoute /v1/traces
    instrumentations: [
      new HttpInstrumentation(), // spans serveur/client HTTP + propagation W3C traceparent
      new ExpressInstrumentation({ ignoreLayersType: [ExpressLayerType.MIDDLEWARE] }), // sans le bruit query/jsonParser/expressInit
      new UndiciInstrumentation(), // fetch() natif : appels sortants (gateway MCP, Keycloak, Ollama…)
      new PgInstrumentation({ enhancedDatabaseReporting: false }), // pas de valeurs de paramètres SQL dans les traces
    ],
  });
  sdk.start();
  const stop = () => sdk.shutdown().finally(() => process.exit(0));
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  console.log(`[otel] traces → ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT} (service=${process.env.OTEL_SERVICE_NAME ?? "unknown-service"})`);
}
