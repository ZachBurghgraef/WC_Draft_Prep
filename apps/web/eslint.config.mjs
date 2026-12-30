import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import tseslint from "typescript-eslint";

const COLOR_CLASS =
  "(bg|text|border(-[trblxy])?|ring|outline|fill|stroke|divide|decoration|accent|from|via|to|shadow|placeholder|caret)";
const STOCK =
  "((slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]+|black|white)";

/** Rules against classes that a theme can't change, in one kind of string. */
const offTheme = (node, text) => [
  {
    selector: `${node}[${text}=/(^|[ :])${COLOR_CLASS}-(${STOCK}|\\[#)/]`,
    message: "Use a color name from src/themes/names.css, so every color theme can change it.",
  },
  {
    selector: `${node}[${text}=/(^|[ :])rounded(-[trbl]{1,2})?(-(xs|sm|md|lg|xl|[2-4]xl))?( |$)/]`,
    message: "Use a corner name (rounded-control, -tile, -card, -panel) or a shared part.",
  },
];

/** Dates in the reader's time zone come from one client-only file, because the server's zone is wrong. */
const zonelessDate = [
  "CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]",
  "NewExpression[callee.property.name='DateTimeFormat']",
].map((node) => ({
  selector: `${node}:not(:has(Property[key.name='timeZone']))`,
  message: "Use src/components/local-time.tsx for the reader's time zone, or name a timeZone.",
}));

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true },
      ],
      eqeqeq: ["error", "smart"],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  // Rules that need type information.
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/prefer-nullish-coalescing": [
        "error",
        { ignorePrimitives: { boolean: true } },
      ],
      "@typescript-eslint/no-base-to-string": "error",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
    },
  },
  // In a test, a wrong `!` fails the test, which is the point of it.
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "e2e/**"],
    rules: { "@typescript-eslint/no-non-null-assertion": "off" },
  },
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    rules: { "no-restricted-syntax": ["error", ...zonelessDate] },
  },
  // Pages and components are built from src/lib, never the other way round.
  {
    files: ["src/lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^@|\\.\\.)/(app|components)/",
              message: "src/lib can't import from pages or components. Move what they share here.",
            },
          ],
        },
      ],
    },
  },
  // Pages use the names in src/themes/names.css, so any theme can dress them (docs/themes.md).
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/components/type-badge.tsx"], // Pokémon type colors are the same in every theme
    rules: {
      "no-restricted-syntax": [
        "error",
        ...offTheme("Literal", "value"),
        ...offTheme("TemplateElement", "value.raw"),
        ...zonelessDate, // this list replaces the one above
      ],
    },
  },
  {
    files: ["src/components/local-time.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...offTheme("Literal", "value"),
        ...offTheme("TemplateElement", "value.raw"),
      ],
    },
  },
  {
    files: ["scripts/**"],
    rules: { "no-console": "off" },
  },
  // Formatting is Prettier's job; turn off rules that fight it.
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Test output:
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
