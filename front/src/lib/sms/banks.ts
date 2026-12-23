import { normalizeSms } from "./normalize";

export const CBI_DIRECTORY = "https://cbi.ir/BanksInstitutions/BankInstitute.aspx";
export const REGISTRY_REVIEWED = "2026-12-20";
export const SHAPARAK_REPORT = "https://files.irdatahub.com/CBI/SHAPARAK/1405/SHAPARAK-1405-08.pdf";

export type BankDefinition = {
  id: string;
  fa: string;
  en: string;
  aliases?: readonly string[];
  status: "listed" | "digital" | "legacy" | "registry-check";
  parent?: string;
  icon?: string;
  sources?: readonly string[];
  senders?: readonly { value: string; source: string; announced: string; historical?: boolean }[];
  templates?: readonly string[];
};

export const iranianBanks: readonly BankDefinition[] = [
  { id: "melli", fa: "بانک ملی ایران", en: "Bank Melli Iran", aliases: ["بانک ملی", "ملی", "Melli Bank", "Bank Melli"], status: "listed", icon: "melli", senders: [
    { value: "30009417", source: "https://khabarfarsi.com/u/165863315", announced: "1402/11/03" },
    { value: "700717", source: "https://khabarfarsi.com/u/165863315", announced: "1402/11/03", historical: true },
  ] },
  { id: "sepah", fa: "بانک سپه", en: "Bank Sepah", aliases: ["سپه", "Sepah Bank"], status: "listed", icon: "sepah" },
  { id: "post", fa: "پست بانک ایران", en: "Post Bank of Iran", aliases: ["پست بانک", "Post Bank"], status: "listed" },
  { id: "maskan", fa: "بانک مسکن", en: "Bank Maskan", aliases: ["مسکن", "Maskan Bank"], status: "listed", icon: "maskan" },
  { id: "keshavarzi", fa: "بانک کشاورزی", en: "Bank Keshavarzi", aliases: ["کشاورزی", "Keshavarzi Bank"], status: "listed", icon: "keshavarzi" },
  { id: "industry-mine", fa: "بانک صنعت و معدن", en: "Bank of Industry and Mine", aliases: ["صنعت و معدن", "Bank Sanat o Madan"], status: "listed" },
  { id: "export-development", fa: "بانک توسعه صادرات ایران", en: "Export Development Bank of Iran", aliases: ["بانک توسعه صادرات", "توسعه صادرات", "EDBI"], status: "listed" },
  { id: "cooperative-development", fa: "بانک توسعه تعاون", en: "Tose'e Ta'avon Bank", aliases: ["توسعه تعاون", "Cooperative Development Bank", "Tosee Taavon Bank"], status: "listed" },
  { id: "mellat", fa: "بانک ملت", en: "Bank Mellat", aliases: ["ملت", "Mellat Bank"], status: "listed", icon: "mellat", templates: ["mellat-compact-clock"], sources: ["https://github.com/amir2139/HomiBank"] },
  { id: "saderat", fa: "بانک صادرات ایران", en: "Bank Saderat Iran", aliases: ["بانک صادرات", "صادرات", "Saderat Bank", "Bank Saderat"], status: "listed", icon: "saderat" },
  { id: "tejarat", fa: "بانک تجارت", en: "Bank Tejarat", aliases: ["تجارت", "Tejarat Bank"], status: "listed", icon: "tejarat", templates: ["tejarat-labelled"], sources: ["https://github.com/KooroshAfshoon/Jiring"] },
  { id: "refah", fa: "بانک رفاه کارگران", en: "Bank Refah Kargaran", aliases: ["بانک رفاه", "رفاه", "Refah Bank", "Bank Refah"], status: "listed", icon: "refah" },
  { id: "eghtesad-novin", fa: "بانک اقتصادنوین", en: "Eghtesad Novin Bank", aliases: ["بانک اقتصاد نوین", "اقتصاد نوین", "اقتصادنوین", "EN Bank"], status: "listed", icon: "eghtesad-novin" },
  { id: "parsian", fa: "بانک پارسیان", en: "Parsian Bank", aliases: ["پارسیان", "Bank Parsian"], status: "listed", icon: "parsian" },
  { id: "pasargad", fa: "بانک پاسارگاد", en: "Bank Pasargad", aliases: ["پاسارگاد", "Pasargad Bank"], status: "listed", icon: "pasargad" },
  { id: "saman", fa: "بانک سامان", en: "Saman Bank", aliases: ["سامان", "Bank Saman"], status: "listed", icon: "saman", senders: [
    { value: "9999920000", source: "https://armaneghtesadi.com/449817/", announced: "1398/11/16" },
    { value: "99220000", source: "https://sobh-eqtesad.ir/wp-content/uploads/2023/02/1401-12-09.pdf#page=6", announced: "1401/12/09" },
    { value: "200020", source: "https://sobh-eqtesad.ir/wp-content/uploads/2023/02/1401-12-09.pdf#page=6", announced: "1401/12/09" },
    { value: "20000", source: "https://www.linkedin.com/feed/update/urn:li:activity:6194093011916414976/", announced: "prior to 1398/11/16", historical: true },
  ] },
  { id: "sina", fa: "بانک سینا", en: "Sina Bank", aliases: ["سینا", "Bank Sina"], status: "listed", icon: "sina" },
  { id: "shahr", fa: "بانک شهر", en: "Shahr Bank", aliases: ["شهر", "Bank Shahr", "City Bank"], status: "listed", icon: "shahr" },
  { id: "sarmayeh", fa: "بانک سرمایه", en: "Sarmayeh Bank", aliases: ["سرمایه", "Bank Sarmayeh"], status: "listed" },
  { id: "karafarin", fa: "بانک کارآفرین", en: "Karafarin Bank", aliases: ["کارآفرین", "Bank Karafarin"], status: "listed" },
  { id: "tourism", fa: "بانک گردشگری", en: "Tourism Bank", aliases: ["گردشگری", "Bank Tourism"], status: "listed" },
  { id: "day", fa: "بانک دی", en: "Bank Day", aliases: ["دی", "Day Bank", "Dey Bank"], status: "listed" },
  { id: "middle-east", fa: "بانک خاورمیانه", en: "Middle East Bank", aliases: ["بانک خاور میانه", "خاورمیانه", "خاور میانه", "Middleeast Bank"], status: "listed" },
  { id: "iran-zamin", fa: "بانک ایران زمین", en: "Iran Zamin Bank", aliases: ["بانک ایرانزمین", "ایران زمین", "Bank Iran Zamin"], status: "listed" },
  { id: "mehr-iran", fa: "بانک قرض الحسنه مهر ایران", en: "Mehr Iran Qard al-Hasan Bank", aliases: ["بانک مهر ایران", "مهر ایران", "Mehr Iran Bank"], status: "listed" },
  { id: "resalat", fa: "بانک قرض الحسنه رسالت", en: "Resalat Qard al-Hasan Bank", aliases: ["بانک رسالت", "رسالت", "Resalat Bank", "Bank Resalat"], status: "listed", icon: "resalat" },
  { id: "melal", fa: "موسسه اعتباری ملل", en: "Melal Credit Institution", aliases: ["مؤسسه اعتباری ملل", "اعتباری ملل", "ملل"], status: "listed" },
  { id: "eih", fa: "بانک تجارتی ایران و اروپا", en: "Europäisch-Iranische Handelsbank", aliases: ["EIH Bank", "بانک ایران و اروپا"], status: "listed" },
  { id: "iran-venezuela", fa: "بانک مشترک ایران و ونزوئلا", en: "Iran–Venezuela Bi-National Bank", aliases: ["بانک ایران و ونزوئلا", "بانک مشترک ایران- ونزوئلا", "Iran Venezuela Bank", "IVBB"], status: "listed", sources: ["https://cbi.ir/page/links_en.aspx", "https://www.ivbb.ir/en-US/Portal/1/page/Home"] },
  { id: "standard-chartered", fa: "بانک استاندارد چارتر", en: "Standard Chartered Bank", aliases: ["استاندارد چارتر", "Standard Chartered"], status: "registry-check" },
  { id: "future-bank", fa: "فیوچرز بانک", en: "Future Bank", aliases: ["بانک فیوچرز"], status: "legacy", sources: ["https://hpmgroup.co/en/5-foreign-banks-licensed-iran/"] },
  { id: "islamic-cooperation", fa: "تعاون اسلامی برای سرمایه گذاری", en: "Islamic Cooperation Investment Bank", aliases: ["مصرف التعاون الاسلامی للاستثمار"], status: "legacy", sources: ["https://hpmgroup.co/en/5-foreign-banks-licensed-iran/"] },
  { id: "samen", fa: "موسسه اعتباری ثامن", en: "Samen Credit Institution", aliases: ["مؤسسه اعتباری ثامن", "اعتباری ثامن"], status: "legacy" },
  { id: "ayandeh", fa: "بانک آینده", en: "Ayandeh Bank", aliases: ["آینده", "Bank Ayandeh"], status: "legacy", parent: "melli", icon: "ayandeh" },
  { id: "ansar", fa: "بانک انصار", en: "Ansar Bank", aliases: ["انصار"], status: "legacy", parent: "sepah" },
  { id: "ghavamin", fa: "بانک قوامین", en: "Ghavamin Bank", aliases: ["قوامین", "Qavamin Bank"], status: "legacy", parent: "sepah" },
  { id: "hekmat", fa: "بانک حکمت ایرانیان", en: "Hekmat Iranian Bank", aliases: ["بانک حکمت", "حکمت ایرانیان"], status: "legacy", parent: "sepah" },
  { id: "mehr-eghtesad", fa: "بانک مهر اقتصاد", en: "Mehr Eghtesad Bank", aliases: ["مهر اقتصاد"], status: "legacy", parent: "sepah" },
  { id: "kosar", fa: "موسسه اعتباری کوثر", en: "Kosar Credit Institution", aliases: ["مؤسسه اعتباری کوثر", "بانک کوثر", "اعتباری کوثر"], status: "legacy", parent: "sepah" },
  { id: "noor", fa: "موسسه اعتباری نور", en: "Noor Credit Institution", aliases: ["مؤسسه اعتباری نور", "اعتباری نور"], status: "legacy", parent: "melli" },
  { id: "caspian", fa: "موسسه اعتباری کاسپین", en: "Caspian Credit Institution", aliases: ["مؤسسه اعتباری کاسپین", "اعتباری کاسپین"], status: "legacy" },
  { id: "tosee", fa: "موسسه اعتباری توسعه", en: "Tose'e Credit Institution", aliases: ["مؤسسه اعتباری توسعه", "اعتباری توسعه"], status: "legacy" },
  { id: "askarieh", fa: "موسسه اعتباری عسکریه", en: "Askariyeh Credit Institution", aliases: ["مؤسسه اعتباری عسکریه", "اعتباری عسکریه"], status: "legacy", parent: "melal" },
  { id: "blu", fa: "بلوبانک", en: "BluBank", aliases: ["بلو", "بلو بانک", "بانک بلو", "Blu Bank", "Blu"], status: "digital", parent: "saman", sources: ["https://blubank.com/"] },
  { id: "wepod", fa: "ویپاد", en: "WePod", aliases: ["بانک ویپاد", "وی پاد", "ترابانک پاسارگاد"], status: "digital", parent: "pasargad", sources: ["https://play.google.com/store/apps/details?id=com.dotin.wepod"] },
  { id: "bankino", fa: "بانکینو", en: "Bankino", aliases: ["بانک اینو"], status: "digital", parent: "middle-east", sources: ["https://bankino.digital/"] },
  { id: "tobank", fa: "توبانک", en: "Tobank", aliases: ["تو بانک"], status: "digital", parent: "tourism", sources: ["https://www.tobank.ir/"] },
  { id: "bajet", fa: "باجت", en: "Bajet", status: "digital", parent: "tejarat", sources: ["https://bajet.ir/"] },
  { id: "omid", fa: "امیدبانک", en: "Omid Bank", aliases: ["امید بانک"], status: "digital", parent: "sepah", sources: ["https://omidbank.ir/"] },
  { id: "abank", fa: "آبانک", en: "Abank", aliases: ["آ بانک"], status: "legacy", parent: "ayandeh" },
  { id: "faraz", fa: "فرازبانک", en: "Faraz Bank", aliases: ["فراز بانک"], status: "digital", parent: "iran-zamin" },
  { id: "qbank", fa: "کیوبانک", en: "QBank", aliases: ["کیو بانک"], status: "digital", parent: "mehr-iran", sources: ["https://www.t.me/s/mehreiran_bank?before=14179"] },
  { id: "mehrino", fa: "مهرینو", en: "Mehrino", status: "digital", parent: "mehr-iran", sources: ["https://www.t.me/s/mehreiran_bank?before=14179"] },
  { id: "banket", fa: "بانکت", en: "Banket", status: "digital", parent: "mehr-iran" },
  { id: "bam", fa: "بام بانک ملی", en: "Bam Bank Melli", aliases: ["سامانه بام", "بام"], status: "digital", parent: "melli" },
  { id: "hibank", fa: "های بانک", en: "HiBank", aliases: ["هایبانک", "Hi Bank"], status: "digital", parent: "karafarin" },
];

function headerKey(value: string) {
  return normalizeSms(value).trim().replace(/^[\s*«»:[\]()\-]+|[\s*«»:[\]().\-]+$/gu, "").toLowerCase();
}

const headers = new Map(iranianBanks.flatMap((bank) =>
  [bank.fa, bank.en, ...bank.aliases ?? []].map((alias) => [headerKey(alias), bank] as const),
));
const inlineHeaders = [...headers.keys()]
  .filter((name) => /^(?:بانک|پست بانک|موسسه اعتباری|مؤسسه اعتباری)\s/.test(name) ||
    /^(?:bank\s)|(?:\sbank)$/.test(name))
  .sort((a, b) => b.length - a.length);
const byId = new Map(iranianBanks.map((bank) => [bank.id, bank]));
const senderKey = (sender: string) => normalizeSms(sender).replace(/[\s()-]/g, "").replace(/^(?:\+98|0098|0)(?=\d{10}$)/, "");
const senders = new Map(iranianBanks.flatMap((bank) =>
  (bank.senders ?? []).filter((sender) => !sender.historical).map((sender) => [senderKey(sender.value), bank] as const),
));

export function findBank(name: string): BankDefinition | undefined {
  return headers.get(headerKey(name));
}

export function bankIcon(bank: BankDefinition): string | undefined {
  return bank.icon ?? (bank.parent ? byId.get(bank.parent)?.icon : undefined);
}

export function detectSmsBank(text: string, sender: string | null) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const first = lines[0] ?? "";
  const firstKey = headerKey(first);
  const inline = inlineHeaders.find((name) => firstKey.startsWith(name) &&
    /^(?:\s*[:：»*]|\s+(?:برداشت|واریز|خرید|مانده|موجودی|مبلغ|withdrawal|deposit|purchase|balance)(?!\p{L}))/iu.test(firstKey.slice(name.length)));
  const candidates = new Set([findBank(first) ?? (inline ? headers.get(inline) : undefined), findBank(lines.at(-1) ?? "")].filter((bank) => !!bank));
  const fromSender = sender ? senders.get(senderKey(sender)) : undefined;
  if (fromSender) candidates.add(fromSender);
  // An exact first-line digital header can coexist with its parent bank's footer or sender.
  for (const bank of candidates) {
    if (bank.parent && byId.get(bank.parent)?.status === "listed" && bank.status === "digital") {
      const parent = byId.get(bank.parent);
      if (parent) candidates.delete(parent);
    }
  }
  if (candidates.size > 1) return { bank: undefined, evidence: "conflict" } as const;
  const bank = candidates.values().next().value;
  return { bank, evidence: bank ? (bank === fromSender ? "sender" : "header") : null } as const;
}
