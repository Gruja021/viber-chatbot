const esbuild = require('esbuild');

const isWatch = process.argv.includes('--watch');

const buildOptions = {
  entryPoints: ['src/widget.ts'],
  bundle: true,
  minify: !isWatch,
  outfile: 'dist/widget.js',
  format: 'iife',
  target: ['es2020'],
  platform: 'browser',
};

if (isWatch) {
  esbuild.context(buildOptions).then(ctx => {
    ctx.watch();
    console.log('Watching for changes...');
  });
} else {
  esbuild.build(buildOptions).then(result => {
    console.log('Build complete');
    if (result.errors.length > 0) {
      console.error(result.errors);
    }
  });
}
