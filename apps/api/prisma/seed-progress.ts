import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

const PROGRESS_FILE = join(__dirname, 'seed-progress.log');
const WATCHDOG_MS = Number(process.env.SEED_WATCHDOG_MS ?? 120_000);

let watchdog: NodeJS.Timeout | undefined;

// The Supabase pooler can occasionally stall a query instead of failing. A watchdog turns a
// silent hang into a fast, observable exit so the (idempotent) seed can simply be re-run.
function armWatchdog(): void {
  if (watchdog) clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    appendFileSync(
      PROGRESS_FILE,
      `${new Date().toISOString()} WATCHDOG: no progress for ${WATCHDOG_MS}ms — exiting\n`,
    );
    process.exit(2);
  }, WATCHDOG_MS);
}

export function mark(step: string): void {
  appendFileSync(PROGRESS_FILE, `${new Date().toISOString()} ${step}\n`);
  armWatchdog();
}

export function startRun(): void {
  appendFileSync(PROGRESS_FILE, `\n--- seed run ${new Date().toISOString()} ---\n`);
  armWatchdog();
}
