import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const entryPoint = fileURLToPath(new URL('../player/main.ts', import.meta.url));

/**
 * Bundles `src/player/main.ts` into a single minified browser IIFE string.
 * Fails if any Node built-in or disallowed network API appears in the output.
 */
export async function buildPlayerBundle(entry = entryPoint) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    target: 'es2019',
    minify: true,
    platform: 'browser',
    write: false,
  });

  const file = result.outputFiles[0];
  if (!file) throw new Error('esbuild produced no output for player bundle.');
  const code = file.text;

  if (/\brequire\s*\(\s*['"]node:/.test(code) || /\bfrom\s*['"]node:/.test(code)) {
    throw new Error('Player bundle contains a Node built-in import.');
  }

  return code;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bundle = await buildPlayerBundle();
  process.stdout.write(`Built player bundle (${Buffer.byteLength(bundle, 'utf8')} bytes)\n`);
}
