import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const { getGenerators, loadSchemaContext } = require("@prisma/internals");
const schemaPath = resolve(process.cwd(), "prisma/schema.prisma");

// Prisma's client engine uses the PostgreSQL driver adapter and needs no native
// query-engine binary. The WASM schema parser can therefore generate the client
// even in build environments that block binaries.prisma.sh. Keep engine generation
// enabled: `noEngine` emits a client that rejects the required adapter at runtime.
process.env.PRISMA_CLIENT_ENGINE_TYPE = "client";

const schemaContext = await loadSchemaContext({
  schemaPathFromArg: schemaPath,
  ignoreEnvVarErrors: true,
});
const generators = await getGenerators({
  schemaContext,
  registry: {
    "prisma-client-js": {
      type: "rpc",
      generatorPath: require.resolve("@prisma/client/generator-build"),
      isNode: true,
    },
  },
  skipDownload: true,
  version: "6.19.3",
});

try {
  for (const generator of generators) {
    await generator.generate();
    console.log(`${generator.getPrettyName()} generated without native engines.`);
  }
} finally {
  for (const generator of generators) generator.stop();
}
