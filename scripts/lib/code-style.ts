/* How the code is checked and laid out, read by vite.config.ts: `lint` for Vite+'s linter (Oxlint; pnpm run check lint) and `fmt`
   for its formatter (Oxfmt; pnpm run format). Oxlint reads no stylesheet: biome.json holds the rules for those. */
import type { UserConfig } from "vite-plus";

/** Files nobody here writes by hand, or whose faults are on purpose. */
const LEFT_ALONE = [
  "public/app/_vendor/**",
  "docs/assets/**",
  "**/testfiles/**",
  "scan/fixtures/**",
  "public/app/ui/lists.ts"
];

/** On top of the rules Oxlint counts as plain correctness. */
const RULES = [
  "array-callback-return",
  "default-case-last",
  "jsx-a11y/anchor-ambiguous-text",
  "no-case-declarations",
  "no-constructor-return",
  "no-fallthrough",
  "no-inner-declarations",
  "no-label-var",
  "no-labels",
  "no-proto",
  "no-prototype-builtins",
  "no-redeclare",
  "no-regex-spaces",
  "no-script-url",
  "no-self-compare",
  "no-sequences",
  "no-template-curly-in-string",
  "oxc/no-accumulating-spread",
  "oxc/no-const-enum",
  "prefer-arrow-callback",
  "prefer-const",
  "prefer-numeric-literals",
  "prefer-object-has-own",
  "prefer-regex-literals",
  "prefer-rest-params",
  "react/button-has-type",
  "react/exhaustive-deps",
  "react/jsx-no-comment-textnodes",
  "react/jsx-no-target-blank",
  "react/no-array-index-key",
  "react/no-danger",
  "react/no-unknown-property",
  "react/rules-of-hooks",
  "typescript/adjacent-overload-signatures",
  "typescript/ban-ts-comment",
  "typescript/ban-types",
  "typescript/consistent-type-exports",
  "typescript/no-empty-interface",
  "typescript/no-explicit-any",
  "typescript/no-invalid-void-type",
  "typescript/no-non-null-assertion",
  "typescript/prefer-literal-enum-member",
  "typescript/prefer-optional-chain",
  "unicorn/no-document-cookie",
  "unicorn/no-instanceof-array",
  "unicorn/no-static-only-class",
  "unicorn/prefer-date-now",
  "unicorn/prefer-number-properties"
];

/** Of those, the ones that are wrong about this code more often than right. */
const OFF = [
  "typescript/no-base-to-string",
  "typescript/unbound-method",
  "typescript/restrict-template-expressions",
  "typescript/no-meaningless-void-operator"
];

export const lint: UserConfig["lint"] = {
  plugins: ["typescript", "unicorn", "oxc", "react", "jsx-a11y"],
  categories: { correctness: "error" },
  options: { typeAware: true },
  ignorePatterns: LEFT_ALONE,
  rules: {
    ...Object.fromEntries(RULES.map(rule => [rule, "error"])),
    ...Object.fromEntries(OFF.map(rule => [rule, "off"])),
    // `x == null` asks for null and undefined at once
    eqeqeq: ["error", "always", { null: "ignore" }],
    // `import("./x.ts").T` inside a type is fine
    "typescript/consistent-type-imports": ["error", { disallowTypeAnnotations: false }],
    // a promise nobody waits for hides its error; node:test waits for its own
    "typescript/no-floating-promises": [
      "error",
      {
        allowForKnownSafeCalls: [
          {
            from: "package",
            package: "node:test",
            name: ["test", "it", "describe", "before", "after", "beforeEach", "afterEach"]
          }
        ]
      }
    ]
  },
  // the journeys' fixtures are functions named use(), which no screen calls
  overrides: [{ files: ["**/*.ts", "**/*.js", "**/*.mjs"], rules: { "react/rules-of-hooks": "off" } }]
};

export const fmt: UserConfig["fmt"] = {
  printWidth: 120,
  trailingComma: "none",
  arrowParens: "avoid",
  quoteProps: "preserve",
  sortPackageJson: false,
  ignorePatterns: [...LEFT_ALONE, "**/*.html", "**/*.md", "**/*.yml", "**/*.yaml", "**/*.toml"]
};
