import { it, expect } from 'vitest';
import { encodeSetup, decodeSetup } from '../../src/engine/setup';

it('encodes length, rivals and a base-36 seed', () => {
  expect(encodeSetup({ seed: 123456, rivals: 3, length: 'medium' })).toBe('M3-002N9C');
});
it('decodes case-insensitively with spaces around', () => {
  expect(decodeSetup('  m3-002n9c ')).toEqual({ seed: 123456, rivals: 3, length: 'medium' });
});
it('rejects malformed codes', () => {
  for (const bad of ['X3-000001', 'M4-000001', 'M0-000001', 'M3-ZZZZZZZ', 'M3-00001', 'M3-00000!', ''])
    expect(decodeSetup(bad)).toBeNull();
});
it('round-trips S, M and L', () => {
  for (const length of ['short', 'medium', 'long'] as const)
    expect(decodeSetup(encodeSetup({ seed: 36 ** 6 - 1, rivals: 1, length }))).toEqual({ seed: 36 ** 6 - 1, rivals: 1, length });
});
