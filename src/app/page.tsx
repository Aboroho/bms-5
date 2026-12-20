import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import {
  getRequestActor,
  type RequestActor,
} from "@/modules/identity-access/infrastructure/request-actor";
import { getAuthConfigurationIssue } from "@/modules/identity-access/infrastructure/auth";
import { SignInScreen } from "@/modules/identity-access/presentation/components/sign-in-screen";
import { ApplicationError } from "@/shared/application/application-error";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const setupIssue = getAuthConfigurationIssue();
  if (setupIssue) return <SignInScreen setupIssue={setupIssue} />;

  let actor: RequestActor;
  try {
    actor = await getRequestActor();
  } catch (error) {
    if (error instanceof ApplicationError && error.code === "UNAUTHENTICATED") {
      redirect("/login");
    }
    throw error;
  }

  return (
    <WorkspaceShell
      sessionUser={{
        userId: actor.userId,
        name: actor.name,
        email: actor.email,
        roleName: actor.roleName ?? "Unassigned role",
        isAdministrator: actor.isAdministrator,
        permissions: [...actor.permissions],
      }}
    />
  );
}
