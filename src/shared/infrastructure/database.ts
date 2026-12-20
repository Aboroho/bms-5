import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";

interface AuthUserTable {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  active: boolean;
  roleId: string | null;
  primaryStoreId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface AuthSessionTable {
  id: string;
  expiresAt: Date;
  token: string;
  createdAt: Date;
  updatedAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  userId: string;
}

interface AuthAccountTable {
  id: string;
  accountId: string;
  providerId: string;
  userId: string;
  accessToken: string | null;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: Date | null;
  refreshTokenExpiresAt: Date | null;
  scope: string | null;
  password: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface AuthVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthDatabase {
  users: AuthUserTable;
  sessions: AuthSessionTable;
  accounts: AuthAccountTable;
  verifications: AuthVerificationTable;
}

type DatabaseGlobal = typeof globalThis & {
  __borohoPgPool?: Pool;
  __borohoPrisma?: PrismaClient;
  __borohoKysely?: Kysely<AuthDatabase>;
};

const databaseGlobal = globalThis as DatabaseGlobal;

function getConnectionString(): string {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL must be configured before a database operation can run.");
  }
  return connectionString;
}

export function getPgPool(): Pool {
  if (!databaseGlobal.__borohoPgPool) {
    const pool = new Pool({
      connectionString: getConnectionString(),
      max: Number(process.env.DATABASE_POOL_MAX ?? 12),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: process.env.NODE_ENV === "test",
    });
    pool.on("error", (error) => {
      console.error("[database] Idle PostgreSQL client error.", error.message);
    });
    databaseGlobal.__borohoPgPool = pool;
  }
  return databaseGlobal.__borohoPgPool;
}

export function getPrisma(): PrismaClient {
  if (!databaseGlobal.__borohoPrisma) {
    const adapter = new PrismaPg(getPgPool(), { disposeExternalPool: false });
    databaseGlobal.__borohoPrisma = new PrismaClient({
      adapter,
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return databaseGlobal.__borohoPrisma;
}

export function getKysely(): Kysely<AuthDatabase> {
  if (!databaseGlobal.__borohoKysely) {
    databaseGlobal.__borohoKysely = new Kysely<AuthDatabase>({
      dialect: new PostgresDialect({ pool: getPgPool() }),
    });
  }
  return databaseGlobal.__borohoKysely;
}

export async function closeDatabaseConnections(): Promise<void> {
  const kysely = databaseGlobal.__borohoKysely;
  const prisma = databaseGlobal.__borohoPrisma;
  const pool = databaseGlobal.__borohoPgPool;
  await kysely?.destroy();
  await prisma?.$disconnect();
  // Kysely's Postgres dialect owns the shared pool shutdown when initialized.
  if (!kysely) await pool?.end();
  delete databaseGlobal.__borohoKysely;
  delete databaseGlobal.__borohoPrisma;
  delete databaseGlobal.__borohoPgPool;
}
