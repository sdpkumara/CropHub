if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('CropHub needs Node.js 24 LTS. Install it from https://nodejs.org/en/download');
  process.exit(1);
}

const { createApp } = require('./app');

const app = createApp({ seedDemo: process.env.SEED_DEMO !== 'false' });
const portArgument = process.argv.indexOf('--port');
const port = Number(process.env.PORT || (portArgument >= 0 ? process.argv[portArgument + 1] : 3000));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Choose a port between 1 and 65535.');
  process.exit(1);
}
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`CropHub is running at http://localhost:${port}`);
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') console.error(`Port ${port} is already in use. Stop the other app or choose another PORT.`);
  else console.error(error.message);
  process.exitCode = 1;
});

function shutdown() {
  server.close(() => {
    app.locals.db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
