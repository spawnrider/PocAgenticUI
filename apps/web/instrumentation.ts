// Hook officiel Next.js `register`, appelé pour les runtimes Node ET Edge. Le test POSITIF `=== "nodejs"` suivi d'un import
// d'un fichier séparé est le schéma documenté par Next : webpack retire la branche du bundle Edge, qui ne doit pas
// embarquer @opentelemetry/sdk-node (exporteurs gRPC → `Can't resolve 'stream'`). Le code est dans instrumentation.node.ts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNode } = await import("./instrumentation.node");
    await registerNode();
  }
}
