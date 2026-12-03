// Instrumentation serveur Next.js, runtime Node uniquement (importé par instrumentation.ts, voir le commentaire là-bas).
// Next émet déjà ses spans (rendu, routes) et extrait le `traceparent` entrant ; on ajoute l'export OTLP vers Traceway
// (traces, métriques, logs) et le suivi des fetch() sortants (agent AG-UI, Keycloak).
// Inactif sans OTEL_EXPORTER_OTLP_ENDPOINT. Config par variables standard (voir apps/web/.env.example).
export async function registerNode() {
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT) return;
  const serviceName = process.env.OTEL_SERVICE_NAME ?? "web";
  const [{ NodeSDK }, { OTLPTraceExporter }, { OTLPMetricExporter }, { OTLPLogExporter }, { PeriodicExportingMetricReader }, { BatchLogRecordProcessor }, { UndiciInstrumentation }, { logs, SeverityNumber }, { format }] =
    await Promise.all([
      import("@opentelemetry/sdk-node"),
      import("@opentelemetry/exporter-trace-otlp-http"),
      import("@opentelemetry/exporter-metrics-otlp-http"),
      import("@opentelemetry/exporter-logs-otlp-http"),
      import("@opentelemetry/sdk-metrics"),
      import("@opentelemetry/sdk-logs"),
      import("@opentelemetry/instrumentation-undici"),
      import("@opentelemetry/api"),
      import("node:util"),
    ]);
  new NodeSDK({
    serviceName,
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(), exportIntervalMillis: Number(process.env.OTEL_METRIC_EXPORT_INTERVAL ?? 60_000) })],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
    instrumentations: [new UndiciInstrumentation()],
  }).start();

  // Logs : on double console.* vers OTLP (sortie standard inchangée). SeverityNumber jamais 0 (filtre Traceway).
  const logger = logs.getLogger(serviceName);
  const levels = { log: [SeverityNumber.INFO, "INFO"], info: [SeverityNumber.INFO, "INFO"], warn: [SeverityNumber.WARN, "WARN"], error: [SeverityNumber.ERROR, "ERROR"] } as const;
  for (const [method, [severityNumber, severityText]] of Object.entries(levels) as [keyof typeof levels, (typeof levels)[keyof typeof levels]][]) {
    const original = console[method].bind(console);
    console[method] = (...args: unknown[]) => {
      original(...args);
      try { logger.emit({ severityNumber, severityText, body: format(...args) }); } catch { /* la télémétrie ne doit jamais casser l'app */ }
    };
  }
  console.log(`[otel] traces+métriques+logs → ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT} (service=${serviceName})`);
}
