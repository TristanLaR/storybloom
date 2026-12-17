// All amounts are USD cents. The bundle range is an estimate, never a checkout amount.
export const PRICING = {
  generation: 1499,
  includedRevisions: 5,
  regeneration: 99,
  hardcover: { min: 3999, max: 4999, checkoutEnabled: false },
} as const;

export function usd(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export const hardcoverEstimate = `${usd(PRICING.hardcover.min)}–${usd(PRICING.hardcover.max)}`;
