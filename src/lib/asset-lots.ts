import { moneyToMinor } from "./finance";
import type { AssetLot } from "./v2-types";
import type { Currency } from "./types";

export type LotPosition = {
  quantity: number;
  costMinor: bigint;
  averageCostMinor: bigint;
  realizedMinor: bigint;
};

/**
 * Average-cost basis: each purchase adds quantity and cost (including fees).
 * A sale removes quantity at the current average cost. Realized P/L is proceeds minus that cost, minus sale fees.
 */
export function positionFromLots(lots: readonly AssetLot[], currency: Currency): LotPosition {
  const ordered = [...lots].sort((a, b) => a.at - b.at);
  let quantity = 0;
  let costMinor = BigInt(0);
  let realizedMinor = BigInt(0);
  for (const lot of ordered) {
    const unitMinor = moneyToMinor(lot.unitPrice, currency);
    if (unitMinor === null) continue;
    const fee = BigInt(lot.feeMinor);
    if (lot.kind === "purchase") {
      const added = multiplyQuantity(lot.quantity, unitMinor) + fee;
      quantity += lot.quantity;
      costMinor += added;
    } else {
      const sold = Math.min(quantity, lot.quantity);
      const average = quantity > 0 ? costMinor / BigInt(Math.round(quantity * 1_000_000)) * BigInt(Math.round(sold * 1_000_000)) / BigInt(1_000_000) : BigInt(0);
      const proceeds = multiplyQuantity(sold, unitMinor) - fee;
      realizedMinor += proceeds - average;
      quantity -= sold;
      costMinor -= average;
      if (quantity <= 0) {
        quantity = 0;
        costMinor = BigInt(0);
      }
    }
  }
  const averageCostMinor = quantity > 0 ? costMinor / BigInt(Math.max(1, Math.round(quantity))) : BigInt(0);
  return { quantity, costMinor, averageCostMinor, realizedMinor };
}

function multiplyQuantity(quantity: number, unitMinor: number): bigint {
  return BigInt(Math.round(quantity * unitMinor));
}

export function unrealizedMinor(position: LotPosition, marketUnitPrice: number | null, currency: Currency): bigint | null {
  if (marketUnitPrice === null || position.quantity <= 0) return marketUnitPrice === null ? null : BigInt(0);
  const unitMinor = moneyToMinor(marketUnitPrice, currency);
  if (unitMinor === null) return null;
  return multiplyQuantity(position.quantity, unitMinor) - position.costMinor;
}
