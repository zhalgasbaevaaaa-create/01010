import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './pool.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function migrate(): Promise<void> {
  const sql = await readFile(join(here, 'schema.sql'), 'utf8');
  await db().query(sql);
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!);
if (isMain) {
  migrate()
    .then(() => {
      console.warn('Migration completed.');
      process.exit(0);
    })
    .catch((e) => {
      console.error('Migration failed:', (e as Error).message);
      process.exit(1);
    });
}
