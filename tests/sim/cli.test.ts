import { execFile, fork } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const tsx = resolve('node_modules/tsx/dist/cli.mjs');

const run = (args: string[]) => new Promise<{ code: number; stdout: string; stderr: string }>(done => {
  execFile(process.execPath, [tsx, resolve('src/sim/cli.ts'), ...args], (error, stdout, stderr) => {
    done({ code: error ? Number(error.code) : 0, stdout, stderr });
  });
});

describe('sim command', () => {
  it('gives the same results with one worker and with several', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-'));
    try {
      const summaries = [];
      const tables = [];
      for (const workers of ['1', '3']) {
        const json = join(dir, `nested/${workers}.json`);
        const r = await run(['--games', '4', '--zone-games', '1', '--length', 'short', '--workers', workers, '--json', json]);
        expect(r.code).toBe(1); // so few games can't pass every check
        expect(r.stderr).toContain('8/8');
        summaries.push(JSON.parse(readFileSync(json, 'utf8')));
        tables.push(r.stdout.replace(/^time taken.*$/m, ''));
      }
      expect(summaries[1]).toEqual(summaries[0]);
      expect(tables[1]).toBe(tables[0]);
      expect(summaries[0].main.games).toBe(4);
      expect(summaries[0].zones.off.games).toBe(1);
      expect(tables[0]).toContain('zone focus: off');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);

  it('says when zone focus was skipped', async () => {
    const r = await run(['--games', '1', '--zone-games', '0', '--length', 'short']);
    expect(r.stdout).toContain('zone focus: skipped');
    expect(r.stdout).not.toContain('zone focus: res');
  }, 60_000);

  it('exits with code 2 on a bad argument', async () => {
    const r = await run(['--gmaes', '4']);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('--gmaes');
  }, 60_000);

  it('refuses more workers than there are processors', async () => {
    const r = await run(['--games', '1', '--zone-games', '0', '--workers', '100000']);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('at most');
  }, 60_000);

  it('rejects a --json directory it cannot create before playing any game', async () => {
    const r = await run(['--games', '1', '--zone-games', '0', '--length', 'short', '--json', 'package.json/x.json']);
    expect(r.code).toBe(2);
    expect(r.stderr).not.toContain('playing');
  }, 60_000);

  it('has a worker report a game that throws, naming its setup', async () => {
    const worker = fork(resolve('src/sim/worker.ts'), [], { execArgv: ['--import', 'tsx'] });
    try {
      const reply = await new Promise(done => {
        worker.once('message', done);
        worker.send({ index: 5, job: { group: 'main', setup: { seed: 1, rivals: 3, length: 'short' }, seats: [] } });
      });
      expect(reply).toMatchObject({ index: 5, error: expect.stringContaining('S3-000001 (seed 1)') });
    } finally {
      worker.kill();
    }
  }, 60_000);
});
