import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

/** Pacchetti solo ESM da far trasformare a Jest */
const ESM_PACKAGES = ["jose"];

/** Test unitari della logica dell'app (niente database né browser) */
const jestConfig = createJestConfig({
  testEnvironment: "node",
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  testMatch: ["<rootDir>/src/**/*.test.ts"],
});

export default async () => {
  const config = await jestConfig();
  return {
    ...config,
    transformIgnorePatterns: [`/node_modules/(?!(${ESM_PACKAGES.join("|")})/)`, "^.+\\.module\\.(css|sass|scss)$"],
  };
};
