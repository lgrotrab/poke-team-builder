import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Permite que os testes executados diretamente no Node entendam importações que começam com "@/"
const SRC_ROOT = path.resolve(process.cwd(), "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const relative = specifier.slice(2);
      const target = path.join(SRC_ROOT, relative.endsWith(".js") ? relative : `${relative}.js`);
      return nextResolve(pathToFileURL(target).href, context);
    }
    return nextResolve(specifier, context);
  },
});
