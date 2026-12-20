import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

const migrationsPath = path.resolve(process.cwd(), "prisma/migrations");
const lockKey = "boroho:prisma-migrate-deploy";

async function deployMigrations() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) throw new Error("DATABASE_URL must be set before deploying migrations.");

  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [lockKey]);
    const migrationTable = await client.query<{ exists: boolean }>(
      `SELECT to_regclass('public."_prisma_migrations"') IS NOT NULL AS exists`,
    );
    const publicTables = await client.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
         AND table_name <> '_prisma_migrations'`,
    );
    const hasAppliedMigration = migrationTable.rows[0]?.exists
      ? await client.query<{ exists: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM public."_prisma_migrations"
             WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL
           ) AS exists`,
        )
      : { rows: [{ exists: false }] };
    if (publicTables.rows.length > 0 && !hasAppliedMigration.rows[0]?.exists) {
      throw new Error(
        "Refusing to migrate a non-empty database without completed migration history. Use a fresh disposable database or explicitly reconcile its migration baseline first.",
      );
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS public."_prisma_migrations" (
        "id" VARCHAR(36) PRIMARY KEY NOT NULL,
        "checksum" VARCHAR(64) NOT NULL,
        "finished_at" TIMESTAMPTZ,
        "migration_name" VARCHAR(255) NOT NULL,
        "logs" TEXT,
        "rolled_back_at" TIMESTAMPTZ,
        "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "applied_steps_count" INTEGER NOT NULL DEFAULT 0
      )
    `);

    const entries = (await readdir(migrationsPath, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    if (entries.length === 0) throw new Error("No Prisma migration directories were found.");

    for (const migrationName of entries) {
      const migrationPath = path.join(migrationsPath, migrationName, "migration.sql");
      const migrationSql = await readFile(migrationPath, "utf8");
      const checksum = createHash("sha256").update(migrationSql).digest("hex");
      const records = await client.query<{
        checksum: string;
        finished_at: Date | null;
        rolled_back_at: Date | null;
        logs: string | null;
      }>(
        `SELECT "checksum", "finished_at", "rolled_back_at", "logs"
         FROM public."_prisma_migrations"
         WHERE "migration_name" = $1
         ORDER BY "started_at" DESC`,
        [migrationName],
      );
      const applied = records.rows.find((record) => record.finished_at !== null);
      if (applied) {
        if (applied.checksum !== checksum) {
          throw new Error(
            `Applied migration ${migrationName} has a different checksum. Restore the committed SQL or create a new migration.`,
          );
        }
        console.log(`Already applied ${migrationName}`);
        continue;
      }

      const incomplete = records.rows.find((record) => record.rolled_back_at === null);
      if (incomplete) {
        throw new Error(
          `Migration ${migrationName} has an unfinished prior attempt.${incomplete.logs ? ` ${incomplete.logs}` : ""}`,
        );
      }

      const migrationId = randomUUID();
      await client.query(
        `INSERT INTO public."_prisma_migrations" ("id", "checksum", "migration_name")
         VALUES ($1, $2, $3)`,
        [migrationId, checksum, migrationName],
      );
      console.log(`Applying ${migrationName}`);

      try {
        await client.query("BEGIN");
        await client.query(migrationSql);
        await client.query(
          `UPDATE public."_prisma_migrations"
           SET "finished_at" = now(), "applied_steps_count" = 1
           WHERE "id" = $1`,
          [migrationId],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        const message = error instanceof Error ? error.message : String(error);
        await client.query(`UPDATE public."_prisma_migrations" SET "logs" = $2 WHERE "id" = $1`, [
          migrationId,
          message,
        ]);
        throw new Error(`Migration ${migrationName} failed: ${message}`, { cause: error });
      }
    }
    console.log(`Database migrations are up to date (${entries.length} total).`);
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockKey]).catch(
      () => undefined,
    );
    await client.end();
  }
}

deployMigrations().catch((error: unknown) => {
  console.error("Database migration deployment failed.", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
