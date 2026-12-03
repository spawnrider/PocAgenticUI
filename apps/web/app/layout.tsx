import "@copilotkit/react-ui/styles.css";
import { redirect } from "next/navigation";
import { auth } from "../auth";
import { CopilotKit } from "@copilotkit/react-core";
import { Telemetry } from "../components/Telemetry";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  // Session absente OU jeton Keycloak non renouvelable (`error: "RefreshFailed"`, posé par auth.ts) : sans ce second test, la page
  // s'affiche mais /api/copilotkit répond 401 (runtime_info_fetch_failed). On renvoie vers la connexion.
  if (!session || (session as any).error) redirect("/api/auth/signin?callbackUrl=/");
  return (
    <html lang="fr">
      <body style={{ margin: 0, fontFamily: "system-ui" }}>
        <Telemetry />
        {/* Pas de middleware A2UI intégré de CopilotKit (0.9) : le rendu passe par @a2ui/react (A2uiView). */}
        <CopilotKit runtimeUrl="/api/copilotkit" agent="assistant">{children}</CopilotKit>
      </body>
    </html>
  );
}
