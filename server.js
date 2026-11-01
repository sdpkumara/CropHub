const path = require('node:path');
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }

if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('CropHub needs Node.js 24 LTS. Install it from https://nodejs.org/en/download');
  process.exit(1);
}

const { createApp } = require('./app');

async function start() {
  const portArgument = process.argv.indexOf('--port');
  const port = Number(process.env.PORT || (portArgument >= 0 ? process.argv[portArgument + 1] : 3000));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Choose a port between 1 and 65535.');
  const app = await createApp({ seedDemo: process.env.SEED_DEMO !== 'false' });
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`CropHub is running at http://localhost:${port}`);
    console.log(`Database: MongoDB (${app.locals.db.databaseName})`);
    if (!process.env.MONGODB_URI) console.log(`MongoDB Compass: ${app.locals.mongoUri}`);
  });
  server.on('error', async error => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Stop the other app or choose another PORT.` : error.message);
    await app.locals.close();
    process.exitCode = 1;
  });
  let stopping = false;
  function shutdown() {
    if (stopping) return;
    stopping = true;
    server.close(async () => { await app.locals.close(); process.exit(0); });
    server.closeIdleConnections();
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
start().catch(error => { console.error(error.message); process.exitCode = 1; });
