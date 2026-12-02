// Initialisation OpenTelemetry — chargé AVANT l'application : `tsx --import ./src/otel.ts src/server.ts`.
// Inactif tant que OTEL_EXPORTER_OTLP_ENDPOINT n'est pas défini (tests, dev local sans Traceway).
// Config 100 % par variables d'environnement standard : OTEL_SERVICE_NAME, OTEL_EXPORTER_OTLP_ENDPOINT
// (ex. http://traceway/api/otel — Traceway ne parle qu'OTLP/HTTP), OTEL_EXPORTER_OTLP_HEADERS ("Authorization=Bearer …").
// Même fichier dans services/{agent,bff,mcp-crm} (seule l'instrumentation de base de données diffère) : chaque image n'embarque que son service (ADR 0012).
import { register } from "node:module";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { format } from "node:util";
import { logs, SeverityNumber } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { ExpressInstrumentation, ExpressLayerType } from "@opentelemetry/instrumentation-express";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { IORedisInstrumentation } from "@opentelemetry/instrumentation-ioredis";

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  // Hook ESM : nécessaire pour instrumenter les modules importés en ESM (Node ≥ 20).
  register("@opentelemetry/instrumentation/hook.mjs", import.meta.url);

  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? "unknown-service",
    traceExporter: new OTLPTraceExporter(), // lit OTEL_EXPORTER_OTLP_ENDPOINT/HEADERS, ajoute /v1/traces
    // Métriques : celles des instrumentations (http.server.*, http.client.*…) ; export toutes les 60 s (OTEL_METRIC_EXPORT_INTERVAL en ms).
    metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(), exportIntervalMillis: Number(process.env.OTEL_METRIC_EXPORT_INTERVAL ?? 60_000) })],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })], // ajoute /v1/logs
    instrumentations: [
      new HttpInstrumentation(), // spans serveur/client HTTP + propagation W3C traceparent
      new ExpressInstrumentation({ ignoreLayersType: [ExpressLayerType.MIDDLEWARE] }), // sans le bruit query/jsonParser/expressInit
      new UndiciInstrumentation(), // fetch() natif : appels sortants (gateway MCP, Keycloak, Ollama…)
      new IORedisInstrumentation(),
    ],
  });
  sdk.start();
  // Logs : pas de logger applicatif dans le POC, on double console.* vers OTLP (la sortie standard reste inchangée).
  // Traceway filtre par SeverityNumber (jamais 0) ; trace_id/span_id sont ajoutés si un span est actif.
  const logger = logs.getLogger(process.env.OTEL_SERVICE_NAME ?? "unknown-service");
  const levels = { log: [SeverityNumber.INFO, "INFO"], info: [SeverityNumber.INFO, "INFO"], warn: [SeverityNumber.WARN, "WARN"], error: [SeverityNumber.ERROR, "ERROR"] } as const;
  for (const [method, [severityNumber, severityText]] of Object.entries(levels) as [keyof typeof levels, (typeof levels)[keyof typeof levels]][]) {
    const original = console[method].bind(console);
    console[method] = (...args: unknown[]) => {
      original(...args);
      try { logger.emit({ severityNumber, severityText, body: format(...args) }); } catch { /* la télémétrie ne doit jamais casser l'app */ }
    };
  }
  const stop = () => sdk.shutdown().finally(() => process.exit(0));
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  console.log(`[otel] traces+métriques+logs → ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT} (service=${process.env.OTEL_SERVICE_NAME ?? "unknown-service"})`);
}
