// Builds the game into one HTML file that opens straight from disk.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const bundle = await build({
  entryPoints: [root('src/ui/main.tsx')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  minify: true,
  write: false,
});
// A closing tag inside the script would end it early.
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const styles = await readFile(root('src/ui/styles.css'), 'utf8');

await rm(root('dist'), { recursive: true, force: true });
await mkdir(root('dist'));
await writeFile(root('dist/property-tycoon.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Property Tycoon</title>
<style>
${styles}</style>
</head>
<body>
<div id="app"></div>
<script>
${script}</script>
</body>
</html>
`);
