import { createApp } from './app.js';
import { env } from './env.js';
import { migrate } from './db/migrate.js';
import { startSyncWorker } from './lib/sheets.js';

async function main(): Promise<void> {
  const cfg = env();
  await migrate();
  const app = createApp();
  startSyncWorker();
  app.listen(cfg.PORT, '0.0.0.0', () => {
    console.warn(`API listening on port ${cfg.PORT}`);
  });
}

main().catch((e) => {
  console.error('Startup failed:', (e as Error).message);
  process.exit(1);
});
