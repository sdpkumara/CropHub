const { build } = require('esbuild');
build({
  entryPoints: ['client/src/main.jsx'], bundle: true, outfile: 'public/assets/app.js',
  minify: true, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  target: ['es2022'], legalComments: 'eof'
}).catch(() => { process.exitCode = 1; });
