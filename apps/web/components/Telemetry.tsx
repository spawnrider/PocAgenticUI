"use client";
import { useEffect } from "react";

// Traces navigateur (OpenTelemetry). Les fetch() deviennent des spans CLIENT et portent l'en-tête W3C `traceparent` :
// /api/copilotkit (même origine) automatiquement, le BFF (autre origine) via propagateTraceHeaderCorsUrls.
// Export vers /api/otel/v1/traces (proxy serveur, jamais directement vers Traceway). Pas de zone.js : chaque requête
// démarre sa propre trace. Aucun corps de requête ni donnée de formulaire n'est capturé.
const BFF = process.env.NEXT_PUBLIC_BFF_URL ?? "http://localhost:4000";
let started = false;

export function Telemetry() {
  useEffect(() => {
    if (started || process.env.NEXT_PUBLIC_OTEL_ENABLED !== "true") return;
    started = true;
    void (async () => {
      const [{ TracerProvider, BatchSpanProcessor }, { OTLPTraceExporter }, { FetchInstrumentation }, { registerInstrumentations }, { resourceFromAttributes }] =
        await Promise.all([
          import("@opentelemetry/sdk-trace"),
          import("@opentelemetry/exporter-trace-otlp-http"),
          import("@opentelemetry/instrumentation-fetch"),
          import("@opentelemetry/instrumentation"),
          import("@opentelemetry/resources"),
        ]);
      const provider = new TracerProvider({
        resource: resourceFromAttributes({ "service.name": "web-browser" }),
        spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: "/api/otel/v1/traces" }) })],
      });
      const { trace } = await import("@opentelemetry/api");
      trace.setGlobalTracerProvider(provider);
      registerInstrumentations({
        instrumentations: [
          new FetchInstrumentation({
            propagateTraceHeaderCorsUrls: [new RegExp(`^${BFF.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)],
            ignoreUrls: [/\/api\/otel\//], // ne pas tracer l'export lui-même
          }),
        ],
      });
    })();
  }, []);
  return null;
}
