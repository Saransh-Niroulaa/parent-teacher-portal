import * as esbuild from 'esbuild-wasm';
import fs from 'node:fs';
import path from 'node:path';

const isWatch = process.argv.includes('--watch');
const outDir = path.join(process.cwd(), 'dist');
const assetsDir = path.join(outDir, 'assets');

fs.mkdirSync(assetsDir, { recursive: true });

const rawHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
const builtHtml = rawHtml
  .replace(
    '</head>',
    '    <link rel="stylesheet" href="/assets/main.css" />\n  </head>'
  )
  .replace(
    '<script type="module" src="/src/main.tsx"></script>',
    '<script type="module" src="/assets/main.js"></script>'
  );

fs.writeFileSync(path.join(outDir, 'index.html'), builtHtml, 'utf8');

const buildOptions = {
  entryPoints: [path.join(process.cwd(), 'src', 'main.tsx')],
  bundle: true,
  format: 'esm',
  minify: !isWatch,
  sourcemap: isWatch,
  outdir: assetsDir,
  entryNames: 'main',
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': JSON.stringify(isWatch ? 'development' : 'production'),
  },
  loader: {
    '.css': 'css',
  },
};

if (isWatch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('Watching frontend files with esbuild-wasm...');
} else {
  await esbuild.build(buildOptions);
  console.log('Built frontend bundle to dist/');
  process.exit(0);
}

