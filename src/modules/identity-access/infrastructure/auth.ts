import { kyselyAdapter } from "@better-auth/kysely-adapter";
import { APIError, betterAuth } from "better-auth";
import type { BetterAuthOptions } from "better-auth";
import { ApplicationError } from "@/shared/application/application-error";
import { getKysely } from "@/shared/infrastructure/database";

type AuthInstance = ReturnType<typeof betterAuth>;
let authInstance: AuthInstance | undefined;

export function getAuthConfigurationIssue(): string | null {
  if (!process.env.DATABASE_URL?.trim()) return "DATABASE_URL is not configured.";
  if (!process.env.APP_URL?.trim()) return "APP_URL is not configured.";
  if ((process.env.BETTER_AUTH_SECRET?.trim().length ?? 0) < 32) {
    return "BETTER_AUTH_SECRET must contain at least 32 characters.";
  }
  return null;
}

function requiredEnvironment(name: string, minimumLength = 1): string {
  const value = process.env[name]?.trim();
  if (!value || value.length < minimumLength) {
    throw new ApplicationError(
      "SERVICE_UNAVAILABLE",
      `Authentication is not configured. Set ${name} to enable sign-in.`,
    );
  }
  return value;
}

export function getAuth(): AuthInstance {
  if (authInstance) return authInstance;

  const baseURL = requiredEnvironment("APP_URL");
  const secret = requiredEnvironment("BETTER_AUTH_SECRET", 32);
  const trustedOrigins = [
    baseURL,
    ...(process.env.API_CORS_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ];
  const options: BetterAuthOptions = {
    appName: "Boroho Business Suite",
    baseURL,
    secret,
    database: kyselyAdapter(getKysely(), {
      type: "postgres",
      usePlural: true,
      transaction: true,
    }),
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: false,
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await getKysely()
              .selectFrom("users")
              .select("active")
              .where("id", "=", session.userId)
              .executeTakeFirst();
            if (!user?.active) {
              throw APIError.fromStatus("UNAUTHORIZED", { message: "This account is inactive." });
            }
          },
        },
      },
    },
    user: {
      deleteUser: { enabled: false },
      additionalFields: {
        active: { type: "boolean", required: false, input: false, defaultValue: true },
        roleId: { type: "string", required: false, input: false },
        primaryStoreId: { type: "string", required: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 24,
      // Re-read stored sessions so user deactivation and revocation take effect immediately.
      cookieCache: { enabled: false },
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
    },
  };

  authInstance = betterAuth(options);
  return authInstance;
}
