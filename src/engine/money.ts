/** An amount as the player reads it, such as $1,250 or -$40. */
export function money(n: number): string {
  // Not toLocaleString, which is slow enough to notice over a simulator run.
  return `${n < 0 ? '-' : ''}$${String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ',')}`;
}
