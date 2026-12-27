/** Bidding for a space nobody owns. */
import { useState } from 'preact/hooks';
import { spaceInfo } from '../../engine/query';
import { refusal } from '../../engine/refusals';
import { TUNING } from '../../engine/tuning';
import type { GameState } from '../../engine/types';
import { money } from '../theme';
import { ActionButton, Choice } from './action-button';
import { rentText, zoneText } from './space-card';
import type { TurnPanelProps } from './turn';

const { auctionMinBid, auctionBidStep } = TUNING;

/** Why the field's bid can't be made, or null. The engine takes a bid of 0 as a pass, and any whole dollar amount. */
export function bidRefusal(view: GameState, amount: number): string | null {
  if (!(amount >= auctionMinBid)) return `The lowest bid is ${money(auctionMinBid)}.`;
  if (amount % auctionBidStep !== 0) return `Bids go up in steps of ${money(auctionBidStep)}.`;
  return refusal(view, view.humanSeat!, { type: 'bid', amount });
}

export function AuctionPanel({ view, act }: TurnPanelProps) {
  const [typed, setTyped] = useState(String(auctionMinBid));
  if (view.phase.kind !== 'auction') return null;
  const info = spaceInfo(view, view.phase.spaceId);
  const { cash } = view.players[view.humanSeat!]!;
  const amount = typed.trim() === '' ? NaN : Number(typed);
  const refused = bidRefusal(view, amount);
  return (
    <>
      <h2>Auction: {info.name}</h2>
      <p>{zoneText(info)}</p>
      <dl>
        <dt>List price</dt><dd>{money(info.price)}</dd>
        <dt>Rent now</dt><dd>{rentText(info)}</dd>
        <dt>Your cash</dt><dd>{money(cash)}</dd>
      </dl>
      <p>Bids are secret. The highest wins and ties go to whoever bid first.</p>
      <label class="bid">
        Your bid, in dollars
        <input type="number" min={auctionMinBid} step={auctionBidStep} max={cash} value={typed}
          onInput={(event) => setTyped(event.currentTarget.value)} />
      </label>
      <div class="pair">
        <div class="choice">
          <ActionButton disabled={refused !== null} onClick={() => act({ type: 'bid', amount })}>Bid</ActionButton>
        </div>
        <Choice view={view} act={act} action={{ type: 'bid', amount: 0 }} minor>Pass</Choice>
      </div>
      {refused !== null && <span class="refusal">{refused}</span>}
    </>
  );
}
