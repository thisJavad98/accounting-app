import { toLatinDigits } from "./format";
import { iranianBanks } from "./sms/banks";

/**
 * Published Shaparak card BINs (first 6 digits).
 * Source table: https://kart360.ir/blog/iranian-bank-card-prefixes/ (Mordad 1405).
 * 170019 is also a published Bank Melli local-brand BIN (PAYATE / BINTable).
 * Unknown prefixes stay unidentified.
 */
const CARD_BINS: Record<string, string> = {
  "207177": "export-development",
  "170019": "melli",
  "502229": "pasargad",
  "502806": "shahr",
  "502908": "cooperative-development",
  "502910": "karafarin",
  "502938": "day",
  "504172": "resalat",
  "504706": "shahr",
  "505416": "tourism",
  "505426": "tourism",
  "505785": "iran-zamin",
  "505801": "kosar",
  "585947": "middle-east",
  "585983": "tejarat",
  "589210": "sepah",
  "589463": "refah",
  "603769": "saderat",
  "603770": "keshavarzi",
  "603799": "melli",
  "606256": "melal",
  "606373": "mehr-iran",
  "610433": "mellat",
  "621986": "saman",
  "622106": "parsian",
  "627353": "tejarat",
  "627381": "ansar",
  "627412": "eghtesad-novin",
  "627488": "karafarin",
  "627648": "export-development",
  "627760": "post",
  "627884": "parsian",
  "627961": "industry-mine",
  "628023": "maskan",
  "628157": "tosee",
  "636214": "ayandeh",
  "636949": "hekmat",
  "639194": "parsian",
  "639217": "keshavarzi",
  "639346": "sina",
  "639347": "pasargad",
  "639370": "mehr-eghtesad",
  "639599": "ghavamin",
  "639607": "sarmayeh",
  "991975": "mellat",
};

const banksById = new Map(iranianBanks.map((bank) => [bank.id, bank]));

export type CardBank = {
  id: string;
  fa: string;
  en: string;
  icon?: string;
};

export function detectCardBank(card: string): CardBank | null {
  const digits = toLatinDigits(card).replace(/\D/g, "");
  if (digits.length < 6) return null;
  const id = CARD_BINS[digits.slice(0, 6)];
  if (!id) return null;
  const bank = banksById.get(id);
  if (!bank) return null;
  return { id: bank.id, fa: bank.fa, en: bank.en, icon: bank.icon };
}
