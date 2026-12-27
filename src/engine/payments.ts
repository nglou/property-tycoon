import type { GameState, Payment, Phase } from './types';
import { money } from './money';
import { addLog } from './log';

/** Zero-dollar payments are dropped. */
export function queuePayment(d: GameState, p: Payment): void {
  if (p.amount > 0) d.payments.push(p);
}

/** Pays queued payments in order while the payer can afford them, then moves to `then`, or to `pay` when short. */
export function settlePayments(d: GameState, then: Phase): void {
  while (d.payments.length > 0) {
    const { from, to, amount, reason } = d.payments[0]!;
    const payer = d.players[from]!;
    if (payer.cash < amount) {
      d.phase = { kind: 'pay', then };
      return;
    }
    d.payments.shift();
    payer.cash -= amount;
    const payee = to === null ? null : d.players[to]!;
    if (payee) payee.cash += amount;
    addLog(d, from, `${payer.name} paid ${money(amount)} ${reason}${payee ? ` to ${payee.name}` : ''}.`);
  }
  d.phase = then;
}
