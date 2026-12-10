const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const cache = new Map();

function load(file) {
  const absolute = path.resolve(__dirname, "..", file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const loaded = new Module(absolute, module);
  loaded.filename = absolute;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolute));
  const nativeRequire = Module.createRequire(absolute);
  loaded.require = (name) => {
    if (name === "server-only") return {};
    const candidate = name.startsWith("@/") ? path.resolve(__dirname, "..", name.slice(2)) : name.startsWith(".") ? path.resolve(path.dirname(absolute), name) : null;
    if (candidate && fs.existsSync(`${candidate}.ts`)) return load(path.relative(path.resolve(__dirname, ".."), `${candidate}.ts`));
    return nativeRequire(name);
  };
  cache.set(absolute, loaded);
  loaded._compile(ts.transpileModule(fs.readFileSync(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, absolute);
  return loaded.exports;
}

module.exports = { load };
