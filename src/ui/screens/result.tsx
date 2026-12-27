/** How a finished game ended. */
import { Fragment } from 'preact';
import type { GameState } from '../../engine/types';
import { netWorth } from '../../engine/worth';
import { money } from '../theme';

function outcome(view: GameState): string {
  if (view.phase.kind !== 'over') return '';
  const { winner, reason } = view.phase;
  if (winner === null) return 'You went bankrupt, so nobody won.';
  return `${view.players[winner]!.name} won ${reason === 'target' ? `by reaching ${money(view.target)}` : 'as the last player standing'}.`;
}

const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;

export function ResultScreen({ view, playedMs, onNewGame }: { view: GameState; playedMs: number; onNewGame(): void }) {
  const minutes = Math.floor(playedMs / 60_000);
  const standings = view.players
    .map((player) => ({ player, worth: netWorth(view, player.id) }))
    .sort((a, b) => b.worth - a.worth);
  return (
    <main class="start result">
      <h1>Game over</h1>
      <p class="outcome">{outcome(view)}</p>
      <h2>Final net worth</h2>
      <dl>
        {standings.map(({ player, worth }) => (
          <Fragment key={player.id}><dt>{player.name}</dt><dd>{player.bankrupt ? 'Bankrupt' : money(worth)}</dd></Fragment>
        ))}
      </dl>
      <p>{count(view.round, 'round')}, {minutes < 1 ? 'less than a minute' : count(minutes, 'minute')}</p>
      <button type="button" onClick={onNewGame}>New game</button>
    </main>
  );
}
