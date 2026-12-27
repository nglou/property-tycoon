/** How far everyone is from winning, and the state of the city. */
import { eventInfo } from '../../engine/query';
import type { GameState } from '../../engine/types';
import { netWorth } from '../../engine/worth';
import { money, playerColour } from '../theme';

function roundsText(left: number): string {
  if (left === 0) return 'Ends after this round';
  return left === 1 ? '1 round left' : `${left} rounds left`;
}

export function RacePanel({ view }: { view: GameState }) {
  const event = eventInfo(view);
  return (
    <section class="panel race" aria-label="Race">
      <h2>Race to {money(view.target)}</h2>
      <ul>
        {view.players.map((player) => {
          const worth = netWorth(view, player.id);
          return (
            <li key={player.id}>
              <span class="name">{player.name}</span>
              <span class="worth">{player.bankrupt ? 'Bankrupt' : money(worth)}</span>
              <div class="bar">
                <div style={{ width: `${Math.min(100, (100 * worth) / view.target)}%`, background: playerColour(player) }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p class="facts">
        <span>Your cash <strong>{money(view.players[view.humanSeat!]!.cash)}</strong></span>
        <span>Round {view.round}</span>
      </p>
      {event && (
        <p class="event">
          <strong>{event.name}</strong> {event.text} <span class="hint">{roundsText(event.roundsLeft)}</span>
        </p>
      )}
    </section>
  );
}
