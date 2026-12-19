"use client";

import { Bank, DotsThree, Wallet } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { moneyToMinor } from "@/lib/finance";
import { parseAmountInput } from "@/lib/format";
import { accountBalance } from "@/lib/ledger";
import type { Account, AccountType } from "@/lib/types";
import { v2 } from "@/lib/v2-copy";
import { AppLink } from "./app-link";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

function stampNow() {
  return Date.now();
}

function typeLabel(type: AccountType | undefined, words: (typeof v2)["fa"] | (typeof v2)["en"]) {
  if (type === "cash") return words.cashWallet;
  if (type === "digital") return words.digitalWallet;
  if (type === "bank") return words.bankAccount;
  return words.otherAccount;
}

export function AccountsView() {
  const { settings, accounts, transactions, adjustments, saveAccount } = useStore();
  const words = v2[settings.locale];
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("bank");
  const [bank, setBank] = useState("");
  const [opening, setOpening] = useState("");
  const [maskedCard, setMaskedCard] = useState("");
  const [maskedAccount, setMaskedAccount] = useState("");
  const [notes, setNotes] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(
    () => accounts.filter((account) => showArchived || !account.archived),
    [accounts, showArchived],
  );

  async function create() {
    if (!name.trim()) return;
    const parsed = opening.trim() ? parseAmountInput(opening, settings.currency) : null;
    if (opening.trim() && parsed === null) {
      setError(settings.locale === "fa" ? "مانده اولیه معتبر نیست." : "Enter a valid opening balance.");
      return;
    }
    const now = stampNow();
    const account: Account = {
      id: `acct_${now.toString(36)}`,
      name: name.trim(),
      bank: bank.trim(),
      currency: settings.currency,
      type,
      openingBalance: parsed,
      openingBalanceMinor: parsed === null ? null : moneyToMinor(parsed, settings.currency),
      maskedCard: maskedCard.trim() || undefined,
      maskedAccount: maskedAccount.trim() || undefined,
      identifier: (maskedAccount || maskedCard).replace(/\D/g, "").slice(-4) || undefined,
      icon: type === "cash" ? "wallet" : "bank",
      color: "#c8440f",
      notes: notes.trim(),
      createdAt: now,
      updatedAt: now,
    };
    if (await saveAccount(account)) {
      setName("");
      setBank("");
      setOpening("");
      setMaskedCard("");
      setMaskedAccount("");
      setNotes("");
      setError(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{words.accounts}</h1>
        <button type="button" className={`${secondaryButton} h-11 w-auto px-4 text-sm`} onClick={() => setShowArchived((value) => !value)}>
          {showArchived ? words.hideArchived : words.showArchived}
        </button>
      </div>
      <form className="grid gap-3 rounded-2xl border border-line bg-surface p-4" onSubmit={(event) => { event.preventDefault(); void create(); }}>
        <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder={words.name} />
        <FieldSelect value={type} onChange={(event) => setType(event.target.value as AccountType)}>
          <option value="bank">{words.bankAccount}</option>
          <option value="cash">{words.cashWallet}</option>
          <option value="digital">{words.digitalWallet}</option>
          <option value="other">{words.otherAccount}</option>
        </FieldSelect>
        <input className={inputClass} value={bank} onChange={(event) => setBank(event.target.value)} placeholder={words.bank} />
        <input className={inputClass} value={opening} onChange={(event) => setOpening(event.target.value)} placeholder={words.openingUnknown} inputMode="decimal" />
        <div className="grid grid-cols-2 gap-3">
          <input className={inputClass} value={maskedCard} onChange={(event) => setMaskedCard(event.target.value)} placeholder={words.maskedCard} inputMode="numeric" maxLength={8} />
          <input className={inputClass} value={maskedAccount} onChange={(event) => setMaskedAccount(event.target.value)} placeholder={words.maskedAccount} inputMode="numeric" maxLength={8} />
        </div>
        <input className={inputClass} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={words.notes} />
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <button className={primaryButton} type="submit">{words.addAccount}</button>
      </form>
      <div className="flex flex-col gap-2">
        {visible.map((account) => {
          const balance = accountBalance(account, transactions, adjustments, accounts, settings.currency);
          const Glyph = account.type === "cash" ? Wallet : account.type === "other" ? DotsThree : Bank;
          return (
            <AppLink key={account.id} href={`/app/accounts/${account.id}`} className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-4">
              <span className="flex items-center gap-3">
                <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-sunken" style={{ color: account.color }}>
                  <Glyph size={22} />
                </span>
                <span>
                  <span className="block font-semibold">{account.name}</span>
                  <span className="text-xs text-muted">{account.archived ? words.archive : typeLabel(account.type, words)}</span>
                </span>
              </span>
              <Money value={balance.balance} currency={balance.currency} />
            </AppLink>
          );
        })}
        {!visible.length && <p className="text-sm text-muted">{words.emptyAccounts}</p>}
      </div>
    </div>
  );
}
