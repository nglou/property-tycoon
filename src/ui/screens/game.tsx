/** A game being played: the board, with the panels over its empty corners. */
import { useEffect, useState } from 'preact/hooks';
import { spaceInfo } from '../../engine/query';
import type { Action, GameState } from '../../engine/types';
import { Board, labelOf } from '../board/board';
import { MovesPanel } from '../panels/moves';
import { PropertyList } from '../panels/property-list';
import { RacePanel } from '../panels/race';
import { SpaceCard } from '../panels/space-card';
import { TurnPanel } from '../panels/turn';
import type { Session } from '../session';
import { ResultScreen } from './result';

/** The spaces the current decision is about. */
function highlightsOf({ phase }: GameState): number[] {
  switch (phase.kind) {
    case 'chooseSide': return [...new Set([phase.landing.A, phase.landing.B])];
    case 'buy':
    case 'auction': return [phase.spaceId];
    case 'trade': return [...phase.offer.giveSpaces, ...phase.offer.getSpaces];
    default: return [];
  }
}

export interface GameScreenProps { session: Session; onMenu(): void; onNewGame(): void }

export function GameScreen({ session, onMenu, onNewGame }: GameScreenProps) {
  const [{ view, yourMove, playedMs, saving, error, reply }, setSnapshot] = useState(session.snapshot);
  const [selected, setSelected] = useState<number | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  useEffect(() => session.subscribe(() => setSnapshot(session.snapshot())), [session]);

  if (view.phase.kind === 'over') return <ResultScreen view={view} playedMs={playedMs} onNewGame={onNewGame} />;

  // A refusal needs no message: every refused action is disabled, with its reason beside it.
  const act = (action: Action) => { session.act(action); };
  const raisingCash = yourMove && view.phase.kind === 'pay'; // the turn panel then lists the spaces itself
  return (
    <main class="game">
      <Board view={view} selected={selected} highlights={highlightsOf(view)} onSelect={setSelected} onPoint={setPointed} />
      <div class="left">
        <RacePanel view={view} />
        <MovesPanel view={view} />
      </div>
      <div class="middle">
        <div class="top">
          <button type="button" class="menu" onClick={onMenu}>Menu</button>
          <p class="caption">
            {pointed === null ? 'Point at a space to see what it is. Choose it for its details.' : labelOf(view, spaceInfo(view, pointed))}
          </p>
        </div>
        {error !== null && <p class="notice" role="alert">{error}</p>}
        {!saving && <p class="notice" role="alert">This browser isn't saving your game. Keep this page open.</p>}
        {reply !== null && (
          <p class="notice" role="status">
            {view.players[reply.from]!.name} {reply.accepted ? 'accepted' : 'rejected'} your offer: {reply.text}
          </p>
        )}
      </div>
      <div class="right">
        <TurnPanel view={view} act={act} onSelect={setSelected} />
        {selected !== null && <SpaceCard key={selected} view={view} spaceId={selected} act={act} />}
        {!raisingCash && <PropertyList view={view} onSelect={setSelected} />}
      </div>
    </main>
  );
}
