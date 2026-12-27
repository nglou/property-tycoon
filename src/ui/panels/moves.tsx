/** The latest lines of the game's log. */
import { newSince } from '../../engine/query';
import type { GameState, LogEntry } from '../../engine/types';

const SHOWN = 8;

export function MovesPanel({ view }: { view: GameState }) {
  const { log } = view;
  const since = newSince(view, view.humanSeat!);
  const first = Math.max(0, log.length - SHOWN);
  const lines = (entries: LogEntry[]) => <ol>{entries.reverse().map(({ text }, i) => <li key={i}>{text}</li>)}</ol>;
  const fresh = log.slice(Math.max(first, since));
  const earlier = log.slice(first, Math.max(first, since));
  return (
    <section class="panel moves" aria-label="Recent moves">
      <h2>Recent moves</h2>
      {fresh.length > 0 && <div class="new"><h3>Since your last turn</h3>{lines(fresh)}</div>}
      {earlier.length > 0 && <div><h3>Before that</h3>{lines(earlier)}</div>}
      {log.length === 0 && <p>None yet.</p>}
    </section>
  );
}
