// OpenTelemetry pour Strapi (Koa/Node) — chargé avant l'app : NODE_OPTIONS="--require /app/otel.cjs" (voir docker-compose.yml).
// Inactif sans OTEL_EXPORTER_OTLP_ENDPOINT. Config par variables standard (OTEL_SERVICE_NAME, OTEL_EXPORTER_OTLP_*), comme
// services/*/src/otel.ts (ADR 0012). Strapi est en CommonJS : pas de hook ESM nécessaire. Traces + métriques + logs → Traceway.
if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  const { format } = require("node:util");
  const { logs, SeverityNumber } = require("@opentelemetry/api");
  const { NodeSDK } = require("@opentelemetry/sdk-node");
  const { OTLPTraceExporter } = require("@opentelemetry/exporter-trace-otlp-http");
  const { OTLPMetricExporter } = require("@opentelemetry/exporter-metrics-otlp-http");
  const { OTLPLogExporter } = require("@opentelemetry/exporter-logs-otlp-http");
  const { PeriodicExportingMetricReader } = require("@opentelemetry/sdk-metrics");
  const { BatchLogRecordProcessor } = require("@opentelemetry/sdk-logs");
  const { HttpInstrumentation } = require("@opentelemetry/instrumentation-http");
  const { PgInstrumentation } = require("@opentelemetry/instrumentation-pg");
  const { UndiciInstrumentation } = require("@opentelemetry/instrumentation-undici");

  const serviceName = process.env.OTEL_SERVICE_NAME || "strapi";
  const sdk = new NodeSDK({
    serviceName,
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(), exportIntervalMillis: Number(process.env.OTEL_METRIC_EXPORT_INTERVAL || 60000) })],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
    instrumentations: [new HttpInstrumentation(), new UndiciInstrumentation(), new PgInstrumentation({ enhancedDatabaseReporting: false })],
  });
  sdk.start();

  // Logs : on double console.* vers OTLP. Le logger interne de Strapi n'est pas branché (non vérifié) : à examiner une fois lancé.
  const logger = logs.getLogger(serviceName);
  const levels = { log: [SeverityNumber.INFO, "INFO"], info: [SeverityNumber.INFO, "INFO"], warn: [SeverityNumber.WARN, "WARN"], error: [SeverityNumber.ERROR, "ERROR"] };
  for (const [method, [severityNumber, severityText]] of Object.entries(levels)) {
    const original = console[method].bind(console);
    console[method] = (...args) => {
      original(...args);
      try { logger.emit({ severityNumber, severityText, body: format(...args) }); } catch {}
    };
  }
  const stop = () => sdk.shutdown().finally(() => process.exit(0));
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  console.log(`[otel] traces+métriques+logs → ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT} (service=${serviceName})`);
}
