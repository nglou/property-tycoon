/** Which side of a split to take. */
import { sideOptions, type SideOption } from '../../engine/query';
import { TUNING } from '../../engine/tuning';
import type { GameState } from '../../engine/types';
import { money, ZONE_COLOURS, ZONE_NAMES } from '../theme';
import { ActionButton } from './action-button';
import type { TurnPanelProps } from './turn';

/** What stopping there means, or null at GO, where the payment says it all. */
function landingText(view: GameState, { landing, owner, price, rent }: SideOption): string | null {
  if (price !== null) return `For sale at ${money(price)}`;
  if (owner === view.humanSeat) return 'Your own space';
  if (owner !== null) return `${rent > 0 ? `Pay ${money(rent)} rent` : 'No rent to pay'} to ${view.players[owner]!.name}`;
  return view.board.spaces[landing]!.kind === 'event' ? 'City event' : null;
}

export function SideChoice({ view, act }: TurnPanelProps) {
  if (view.phase.kind !== 'chooseSide') return null;
  const [first, second] = view.phase.dice;
  return (
    <>
      <h2>You rolled {first + second}. Which way?</h2>
      {sideOptions(view).map((option) => {
        const { side, zone, landing, fees, passesGo } = option;
        const text = landingText(view, option);
        const { fill, edge } = ZONE_COLOURS[zone];
        return (
          <div key={side} class="choice side" style={{ '--fill': fill, '--edge': edge }}>
            <ActionButton onClick={() => act({ type: 'chooseSide', side })}>
              <strong>{ZONE_NAMES[zone]}</strong>
              <span>{view.board.spaces[landing]!.name}</span>
              {text && <span>{text}</span>}
              {fees > 0 && <span>plus {money(fees)} in fees on the way</span>}
              {passesGo && <span>Collect {money(TUNING.goReward)} at GO</span>}
            </ActionButton>
          </div>
        );
      })}
    </>
  );
}
