export type ShareInput = { userId: string; amountRial: number };

export function equalSplit(totalRial: number, userIds: string[]): ShareInput[] {
  if (!Number.isInteger(totalRial) || totalRial <= 0) {
    throw new Error("invalid_amount");
  }
  if (userIds.length === 0) throw new Error("no_members");
  const base = Math.floor(totalRial / userIds.length);
  let remainder = totalRial - base * userIds.length;
  return userIds.map((userId) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { userId, amountRial: base + extra };
  });
}

export function customSplit(totalRial: number, shares: ShareInput[]): ShareInput[] {
  if (!Number.isInteger(totalRial) || totalRial <= 0) {
    throw new Error("invalid_amount");
  }
  if (shares.length === 0) throw new Error("no_members");
  const seen = new Set<string>();
  let sum = 0;
  for (const share of shares) {
    if (!share.userId || seen.has(share.userId)) throw new Error("invalid_share");
    if (!Number.isInteger(share.amountRial) || share.amountRial < 0) throw new Error("invalid_share");
    seen.add(share.userId);
    sum += share.amountRial;
  }
  if (sum !== totalRial) throw new Error("share_mismatch");
  return shares;
}
