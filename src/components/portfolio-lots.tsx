"use client";

import { useState } from "react";
import { positionFromLots, unrealizedMinor } from "@/lib/asset-lots";
import { canUsePlusFeature } from "@/lib/entitlements";
import { moneyToMinor } from "@/lib/finance";
import { newId, parseAmountInput, timestampNow } from "@/lib/format";
import type { AssetLotKind } from "@/lib/v2-types";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { inputClass, secondaryButton } from "./ui";

export function PortfolioLots() {
  const { t, settings, holdings, assetLots, entitlement, saveAssetLot } = useStore();
  const plus = canUsePlusFeature("advancedPortfolio", entitlement);
  const [holdingId, setHoldingId] = useState(holdings[0]?.id ?? "");
  const [kind, setKind] = useState<AssetLotKind>("purchase");
  const [quantityText, setQuantityText] = useState("");
  const [priceText, setPriceText] = useState("");
  const [feeText, setFeeText] = useState("");
  const selected = holdings.find((holding) => holding.id === holdingId) ?? holdings[0];
  const lots = assetLots.filter((lot) => lot.holdingId === selected?.id);
  const position = selected ? positionFromLots(lots, selected.currency ?? settings.currency) : null;

  async function addLot() {
    if (!plus || !selected) return;
    const quantity = Number(quantityText);
    const unitPrice = parseAmountInput(priceText, selected.currency ?? settings.currency);
    const fee = feeText.trim() ? parseAmountInput(feeText, selected.currency ?? settings.currency) : 0;
    const feeMinor = fee === null ? null : moneyToMinor(fee, selected.currency ?? settings.currency);
    if (!Number.isFinite(quantity) || quantity <= 0 || unitPrice === null || fee === null || feeMinor === null) return;
    await saveAssetLot({
      id: newId(),
      holdingId: selected.id,
      kind,
      quantity,
      unitPrice,
      fee,
      feeMinor,
      currency: selected.currency ?? settings.currency,
      at: timestampNow(),
    });
    setQuantityText("");
    setPriceText("");
    setFeeText("");
  }

  if (!holdings.length && !assetLots.length) return null;

  return (
    <section className="flex flex-col gap-3 px-5">
      <h2 className="font-bold">{t.v2.lots}</h2>
      {position && selected && (
        <div className="flex flex-col gap-2 rounded-2xl bg-sunken p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted">{t.v2.averageCost}</span><Money value={position.averageCostMinor} currency={selected.currency ?? settings.currency} /></div>
          <div className="flex justify-between"><span className="text-muted">{t.v2.realized}</span><Money value={position.realizedMinor} currency={selected.currency ?? settings.currency} /></div>
          <div className="flex justify-between"><span className="text-muted">{t.v2.unrealized}</span><span>{unrealizedMinor(position, null, selected.currency ?? settings.currency) === null ? t.v2.estimate : ""}</span></div>
        </div>
      )}
      {lots.length > 0 && (
        <ul className="flex flex-col gap-2">
          {lots.map((lot) => (
            <li key={lot.id} className="rounded-2xl bg-sunken p-4 text-sm">
              {lot.kind === "sale" ? t.v2.sale : t.v2.purchase} · {lot.quantity}
            </li>
          ))}
        </ul>
      )}
      {plus && selected ? (
        <div className="flex flex-col gap-3">
          <FieldSelect value={selected.id} onChange={(event) => setHoldingId(event.target.value)} aria-label={t.v2.lots}>
            {holdings.map((holding) => <option key={holding.id} value={holding.id}>{holding.kind}</option>)}
          </FieldSelect>
          <FieldSelect value={kind} onChange={(event) => setKind(event.target.value as AssetLotKind)} aria-label={t.v2.kind}>
            <option value="purchase">{t.v2.purchase}</option>
            <option value="sale">{t.v2.sale}</option>
          </FieldSelect>
          <input className={inputClass} inputMode="decimal" value={quantityText} onChange={(event) => setQuantityText(event.target.value)} placeholder={t.v2.quantity} />
          <input className={inputClass} inputMode="decimal" value={priceText} onChange={(event) => setPriceText(event.target.value)} placeholder={t.v2.unitPrice} />
          <input className={inputClass} inputMode="decimal" value={feeText} onChange={(event) => setFeeText(event.target.value)} placeholder={t.v2.fee} />
          <button type="button" className={secondaryButton} onClick={() => void addLot()}>{t.v2.lots}</button>
        </div>
      ) : (
        <PlusGate feature="advancedPortfolio">
          <p className="text-sm text-muted">{t.v2.existingRecords}</p>
        </PlusGate>
      )}
    </section>
  );
}
