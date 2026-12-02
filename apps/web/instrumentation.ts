// Instrumentation serveur Next.js (hook officiel `register`). Next émet déjà ses spans (rendu, routes) et extrait le
// `traceparent` entrant ; on ajoute l'export OTLP vers Traceway et le suivi des fetch() sortants (agent AG-UI, Keycloak).
// Inactif sans OTEL_EXPORTER_OTLP_ENDPOINT. Config par variables standard (voir apps/web/.env.example).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.OTEL_EXPORTER_OTLP_ENDPOINT) return;
  const { NodeSDK } = await import("@opentelemetry/sdk-node");
  const { OTLPTraceExporter } = await import("@opentelemetry/exporter-trace-otlp-http");
  const { UndiciInstrumentation } = await import("@opentelemetry/instrumentation-undici");
  new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? "web",
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [new UndiciInstrumentation()],
  }).start();
  console.log(`[otel] traces → ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT} (service=${process.env.OTEL_SERVICE_NAME ?? "web"})`);
}
