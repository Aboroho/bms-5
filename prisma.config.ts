import { PrismaPg } from "@prisma/adapter-pg";
import { defineConfig } from "prisma/config";

const adapter = async () =>
  new PrismaPg({
    // Formatting and schema-to-schema diffs do not connect. Use a deliberately
    // local fallback for those commands when DATABASE_URL is absent; any
    // database operation still requires the real deployment URL.
    connectionString:
      process.env.DATABASE_URL ?? "postgresql://bms:bms@127.0.0.1:5432/bms?schema=public",
  });

export default defineConfig({
  experimental: { adapter: true },
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "pnpm db:seed",
  },
  engine: "js",
  adapter,
});
