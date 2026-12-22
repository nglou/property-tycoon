/** A child process of the sim command: plays each game it is sent and replies with the record. */
import { encodeSetup } from '../engine/setup';
import { playGame, type GameRecord } from './play';
import type { Job } from './plan';

export interface Request { index: number; job: Job }
export type Reply = { index: number; record: GameRecord } | { index: number; error: string };

process.on('message', ({ index, job }: Request) => {
  let reply: Reply;
  try {
    reply = { index, record: playGame(job.setup, job.seats) };
  } catch (error) {
    const detail = error instanceof Error ? error.stack ?? error.message : String(error);
    reply = { index, error: `game ${encodeSetup(job.setup)} (seed ${job.setup.seed}) threw: ${detail}` };
  }
  process.send!(reply);
});
