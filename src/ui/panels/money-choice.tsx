/** Selling, mortgaging or lifting the mortgage of one space. */
import type { MoneyOption } from '../../engine/query';
import type { GameState } from '../../engine/types';
import { money } from '../theme';
import { type Act, Choice } from './action-button';

const LABELS: Record<MoneyOption['action']['type'], string> = {
  sell: 'Sell a level', mortgage: 'Mortgage', unmortgage: 'Lift the mortgage',
};

export function MoneyChoice({ view, act, option, quiet }: { view: GameState; act: Act; option: MoneyOption; quiet?: boolean }) {
  const { action, amount } = option;
  return (
    // A new button for each level and kind, so that a double-click can't sell twice or undo itself.
    <Choice key={`${action.type}-${view.holdings[action.spaceId]!.level}`} view={view} act={act} action={action} minor quiet={quiet}>
      {LABELS[action.type]} for {money(Math.abs(amount))}
    </Choice>
  );
}
