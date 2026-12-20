import { SignInScreen } from "@/modules/identity-access/presentation/components/sign-in-screen";
import { getAuthConfigurationIssue } from "@/modules/identity-access/infrastructure/auth";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <SignInScreen setupIssue={getAuthConfigurationIssue()} />;
}
