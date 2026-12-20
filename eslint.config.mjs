import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const config = [
  ...nextCoreWebVitals,
  ...nextTypeScript,
  {
    ignores: [".next/**", "node_modules/**", "coverage/**", "prisma/generated/**"],
  },
  {
    files: ["src/modules/**/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "next", message: "Domain policies must remain framework independent." },
            { name: "react", message: "Domain policies must remain UI independent." },
            { name: "@prisma/client", message: "Domain policies must not depend on persistence." },
          ],
        },
      ],
    },
  },
];

export default config;
