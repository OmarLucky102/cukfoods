import { statSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

function isFile(candidate) {
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

const root = path.resolve(import.meta.dirname, "..");

const fixedAliases = new Map([
  ["server-only", "data:text/javascript,export {};"],
  [
    "next/server",
    pathToFileURL(path.join(root, "node_modules/next/server.js")).href,
  ],
  [
    "@/lib/server/payments",
    pathToFileURL(
      path.join(root, "tests/fakes/payments-repository.mjs")
    ).href,
  ],
  [
    "@/lib/server/orders",
    pathToFileURL(
      path.join(root, "tests/fakes/orders-repository.mjs")
    ).href,
  ],
  [
    "@/lib/server/order-lookup",
    pathToFileURL(
      path.join(root, "tests/fakes/order-lookup-repository.mjs")
    ).href,
  ],
  [
    "@/lib/server/newsletter",
    pathToFileURL(
      path.join(root, "tests/fakes/newsletter-repository.mjs")
    ).href,
  ],
]);

function resolveLocalFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.js"),
  ];

  for (const candidate of candidates) {
    if (isFile(candidate)) {
      return pathToFileURL(candidate).href;
    }
  }

  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const fixed = fixedAliases.get(specifier);

    if (fixed) {
      return { url: fixed, shortCircuit: true };
    }

    if (specifier.startsWith("@/")) {
      const url = resolveLocalFile(path.join(root, specifier.slice(2)));

      if (url) {
        return { url, shortCircuit: true };
      }
    }

    if (
      specifier.startsWith(".") &&
      context.parentURL?.startsWith("file:") &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = path.dirname(
        new URL(context.parentURL).pathname
      );
      const basePath = path.resolve(parentDir, specifier);
      const candidates = [
        basePath,
        `${basePath}.ts`,
        `${basePath}.tsx`,
        `${basePath}.js`,
        `${basePath}.mjs`,
      ];
      const url = candidates
        .filter((candidate) => isFile(candidate))
        .map((candidate) => pathToFileURL(candidate).href)[0];

      if (url) {
        return { url, shortCircuit: true };
      }
    }

    return nextResolve(specifier, context);
  },
});
