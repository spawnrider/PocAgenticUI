import { auth } from "../../../../../auth";

// Proxy OTLP/HTTP navigateur → Traceway (ADR 0012). Le navigateur n'a ni le jeton Traceway (ajouté ici, côté serveur)
// ni besoin du CORS de Traceway (non documenté) : il poste en même origine. Réservé aux utilisateurs connectés et borné
// en taille pour qu'on ne puisse pas injecter de télémétrie arbitraire.
const MAX_BYTES = 1_000_000;

function upstream() {
  const base = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  const raw = process.env.OTEL_EXPORTER_OTLP_HEADERS ?? ""; // "Authorization=Bearer <jeton>"
  const i = raw.indexOf("=");
  if (!base || i < 1) return null;
  return { url: `${base.replace(/\/$/, "")}/v1/traces`, name: raw.slice(0, i).trim(), value: raw.slice(i + 1).trim() };
}

export async function POST(req: Request) {
  if (!(await auth())) return new Response("unauthorized", { status: 401 });
  const up = upstream();
  if (!up) return new Response(null, { status: 204 }); // télémétrie non configurée : on avale
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response("payload too large", { status: 413 });
  const headers: Record<string, string> = { [up.name]: up.value, "content-type": req.headers.get("content-type") ?? "application/json" };
  const enc = req.headers.get("content-encoding");
  if (enc) headers["content-encoding"] = enc;
  try {
    const r = await fetch(up.url, { method: "POST", headers, body });
    return new Response(null, { status: r.ok ? 200 : 502 });
  } catch {
    return new Response(null, { status: 502 });
  }
}
