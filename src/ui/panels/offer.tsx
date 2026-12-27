/** Answering a rival's trade offer. */
import type { GameState } from '../../engine/types';
import { money } from '../theme';
import { Choice } from './action-button';
import type { TurnPanelProps } from './turn';

function describeSide(view: GameState, spaceIds: number[], cash: number): string {
  const items = spaceIds.map((id) => view.board.spaces[id]!.name);
  if (cash > 0) items.push(money(cash));
  if (items.length < 2) return items[0] ?? 'nothing';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export function OfferPanel({ view, act }: TurnPanelProps) {
  if (view.phase.kind !== 'trade') return null;
  const { from, giveSpaces, giveCash, getSpaces, getCash } = view.phase.offer;
  return (
    <>
      <h2>
        {view.players[from]!.name} offers you {describeSide(view, giveSpaces, giveCash)} for {describeSide(view, getSpaces, getCash)}.
      </h2>
      <p>The spaces are outlined on the board. Choose one to see its details.</p>
      {/* The reasons go into the game's log, as a rival's do. */}
      <Choice view={view} act={act} action={{ type: 'respondTrade', accept: true, reason: 'Deal.' }}>Accept</Choice>
      <Choice view={view} act={act} action={{ type: 'respondTrade', accept: false, reason: 'No, thanks.' }} minor>Reject</Choice>
    </>
  );
}
