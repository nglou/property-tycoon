/** Buying the space just landed on. */
import { moneyOptions, spaceInfo } from '../../engine/query';
import { money } from '../theme';
import { Choice } from './action-button';
import { rentText, zoneText } from './space-card';
import type { TurnPanelProps } from './turn';

export function BuyPanel({ view, act }: TurnPanelProps) {
  if (view.phase.kind !== 'buy') return null;
  const human = view.humanSeat!;
  const info = spaceInfo(view, view.phase.spaceId);
  const { cash } = view.players[human]!;
  const canMortgage = view.board.spaces.some(({ id }) =>
    moneyOptions(view, human, id).some(({ action, refusal }) => action.type === 'mortgage' && refusal === null));
  return (
    <>
      <h2>{info.name}</h2>
      <p>{zoneText(info)}</p>
      <dl>
        <dt>Price</dt><dd>{money(info.price)}</dd>
        <dt>Rent now</dt><dd>{rentText(info)}</dd>
        <dt>Your cash</dt><dd>{money(cash)}</dd>
      </dl>
      <Choice view={view} act={act} action={{ type: 'buy' }}>Buy for {money(info.price)}</Choice>
      {cash < info.price && canMortgage && <p>You can mortgage your other spaces first: choose one on the board.</p>}
      <Choice view={view} act={act} action={{ type: 'decline' }} minor>Send to auction</Choice>
    </>
  );
}
