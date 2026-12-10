import { createApp } from './app.js';
import { config, paymentMode } from './config.js';
import { createDatabase, migrate } from './db/index.js';
import { seedDemoData } from './seed.js';

const db = createDatabase(config.databaseFile);
migrate(db);

if (config.seedDemo) {
  const seeded = seedDemoData(db);
  if (seeded) {
    console.log('Seeded AAVIRA demo data (Ananya & Arjun).');
  }
}

const app = createApp(db);

const server = app.listen(config.port, config.host, () => {
  console.log(
    `AAVIRA listening on http://${config.host}:${config.port} · payments: ${paymentMode()} · env: ${
      config.isProd ? 'production' : 'development'
    }`,
  );
});

function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down.`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
