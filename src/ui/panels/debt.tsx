/** Raising the cash for a debt. */
import { debtOf } from '../../engine/query';
import { refusal } from '../../engine/refusals';
import { money } from '../theme';
import { Choice } from './action-button';
import { SpacesByDistrict } from './property-list';
import type { TurnPanelProps } from './turn';

export function DebtPanel({ view, act, onSelect }: TurnPanelProps) {
  const debt = debtOf(view);
  if (debt === null) return null;
  const { amount, reason, to, cash, short } = debt;
  const creditor = to === null ? 'the bank' : view.players[to]!.name;
  const bankrupt = refusal(view, view.humanSeat!, { type: 'bankrupt' }) === null;
  return (
    <>
      <h2>
        You owe {creditor} {reason === 'rent' ? '' : 'a '}{money(amount)} {reason}.
        {short > 0 && ` You're ${money(short)} short.`}
      </h2>
      <p>Your cash: {money(cash)}</p>
      <Choice view={view} act={act} action={{ type: 'pay' }}>Pay {money(amount)}</Choice>
      {bankrupt && (
        <>
          <p>Selling and mortgaging everything would not cover it.</p>
          <Choice view={view} act={act} action={{ type: 'bankrupt' }} minor>Declare bankruptcy</Choice>
        </>
      )}
      <SpacesByDistrict view={view} onSelect={onSelect} raise={act} />
    </>
  );
}
