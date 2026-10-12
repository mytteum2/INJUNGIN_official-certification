export type PriceRounding = 'none' | '10' | '100' | '500' | '1000' | 'ending900';

export function roundPrice(value: number, rounding: PriceRounding) {
  if (rounding === 'ending900') return Math.ceil(value / 1000) * 1000 - 100;
  const unit = rounding === 'none' ? 1 : Number(rounding);
  return Math.round(value / unit) * unit;
}

export function roundPriceUp(value: number, rounding: PriceRounding) {
  if (rounding === 'ending900') return Math.ceil((value + 100) / 1000) * 1000 - 100;
  const unit = rounding === 'none' ? 1 : Number(rounding);
  return Math.ceil(value / unit) * unit;
}

export function nextBulkPrice({
  price,
  cost,
  operation,
  amount,
  rounding,
}: {
  price: number;
  cost: number | null;
  operation: 'percent' | 'amount' | 'margin' | 'margin-increase' | 'set';
  amount: number;
  rounding: PriceRounding;
}) {
  const raw = operation === 'percent'
    ? price * (1 + amount / 100)
    : operation === 'amount'
      ? price + amount
      : operation === 'set'
        ? amount
        : cost === null || amount < 0 || amount >= 100
          ? null
          : cost / (1 - (operation === 'margin-increase' ? Math.min(99.9, costMargin(price, cost)! + amount) : amount) / 100);
  if (raw === null) return null;
  const rounded = roundPrice(raw, rounding);
  return Number.isSafeInteger(rounded) && rounded > 0 && rounded <= 10_000_000 ? rounded : null;
}

export function costMargin(price: number, cost: number | null) {
  return cost === null || price <= 0 ? null : (price - cost) / price * 100;
}
