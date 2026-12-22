/**
 * `npm run sim`: plays rival-only games in parallel and checks the balance.
 * Exits with 0 if every check passes, 1 if one fails and 2 on an error.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeSetup } from '../engine/setup';
import type { Zone } from '../engine/types';
import { checkBalance, summarize, zoneResult, type Check, type ZoneResult } from './metrics';
import type { GameRecord } from './play';
import { parseArgs, planGames, ZONES, type Job } from './plan';
import type { Reply, Request } from './worker';

const WORKER = fileURLToPath(new URL('./worker.ts', import.meta.url));

/** Plays every job on `workers` child processes and returns the records in job order. */
function playAll(jobs: Job[], workers: number): Promise<GameRecord[]> {
  return new Promise((resolve, reject) => {
    const records: GameRecord[] = [];
    const children: ChildProcess[] = [];
    const progressStep = Math.ceil(jobs.length / 20);
    let sent = 0;
    let done = 0;
    let settled = false;

    const fail = (message: string): void => {
      if (settled) return;
      settled = true;
      for (const child of children) child.kill();
      reject(new Error(message));
    };
    const describe = (index: number | undefined): string => (index === undefined
      ? 'between games'
      : `playing game ${encodeSetup(jobs[index]!.setup)} (seed ${jobs[index]!.setup.seed})`);

    const start = (): void => {
      // Workers inherit this process's loader flags, so they can run TypeScript too.
      const child = fork(WORKER, [], { stdio: ['ignore', 2, 'inherit', 'ipc'] });
      let playing: number | undefined;
      const next = (): void => {
        if (sent === jobs.length) {
          playing = undefined;
          child.disconnect();
          return;
        }
        playing = sent++;
        child.send({ index: playing, job: jobs[playing]! } satisfies Request);
      };
      child.on('message', (reply: Reply) => {
        if (settled) return;
        if ('error' in reply) return fail(reply.error);
        records[reply.index] = reply.record;
        done++;
        if (done % progressStep === 0 || done === jobs.length) console.error(`played ${done}/${jobs.length} games`);
        next();
        if (done === jobs.length) {
          settled = true;
          resolve(records);
        }
      });
      child.on('error', error => fail(`worker failed ${describe(playing)}: ${error.message}`));
      child.on('exit', (code, signal) => {
        if (playing !== undefined) fail(`worker died (${signal ?? `exit code ${code}`}) ${describe(playing)}`);
      });
      children.push(child);
      next();
    };

    try {
      for (let i = 0; i < Math.min(workers, jobs.length); i++) start();
    } catch (error) {
      // fork can throw at once; the workers already started must not play on.
      fail(`could not start a worker: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}

function table(checks: Check[]): string {
  const rows = [['check', 'value', 'limit', 'result'], ...checks.map(c =>
    [c.name, Number.isNaN(c.value) ? 'n/a' : c.value.toFixed(3), c.limit, c.pass ? 'PASS' : 'FAIL'])];
  const widths = rows[0]!.map((_, column) => Math.max(...rows.map(row => row[column]!.length)));
  return rows.map(row => row.map((cell, column) => cell.padEnd(widths[column]!)).join('  ').trimEnd()).join('\n');
}

async function main(): Promise<void> {
  const started = Date.now();
  const processors = availableParallelism();
  const options = parseArgs(process.argv.slice(2), processors);
  // Made before any game is played, so a bad path doesn't waste the run.
  if (options.json !== undefined) mkdirSync(dirname(options.json), { recursive: true });
  const workers = options.workers ?? Math.max(1, Math.floor(processors / 2));
  const jobs = planGames(options);
  console.error(`playing ${jobs.length} games with up to ${workers} workers`);
  const records = await playAll(jobs, workers);
  const recordsOf = (group: Job['group']): GameRecord[] => records.filter((_, i) => jobs[i]!.group === group);

  const summary = summarize(recordsOf('main'));
  const zones = options.zoneGames === 0
    ? null
    : Object.fromEntries(ZONES.map(zone => [zone, zoneResult(recordsOf(zone))])) as Record<Zone, ZoneResult>;
  const checks = checkBalance(summary, zones && Object.fromEntries(
    ZONES.map(zone => [zone, zones[zone].winRate])) as Record<Zone, number>);

  console.log(table(checks));
  console.log(`\naverage rounds: ${Number.isNaN(summary.avgRounds) ? 'n/a' : summary.avgRounds.toFixed(1)}`);
  console.log(zones === null
    ? 'zone focus: skipped (--zone-games 0)'
    : `zone timeouts: ${ZONES.map(zone => `${zone} ${zones[zone].timeouts}/${zones[zone].games}`).join(', ')}`);
  console.log(`time taken: ${((Date.now() - started) / 1000).toFixed(1)} s`);

  if (options.json !== undefined) {
    const { games, zoneGames, length, seedStart } = options;
    writeFileSync(options.json, JSON.stringify({ options: { games, zoneGames, length, seedStart }, main: summary, zones, checks }, null, 2) + '\n');
  }
  process.exitCode = checks.every(c => c.pass) ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(`sim: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 2;
});
