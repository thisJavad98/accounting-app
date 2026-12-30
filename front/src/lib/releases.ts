import type { Locale } from "./types";

export const RELEASE_SEEN_KEY = "dakhl:release-notes:seen";
export const RELEASE_SEEN_EVENT = "dakhl:release-notes-seen";

export type LocalizedText = Record<Locale, string>;

export type ReleaseNote = {
  id: string;
  date: LocalizedText;
  title: LocalizedText;
  items: LocalizedText[];
};

/** Newest production release first. Add a new entry whenever production ships user-facing changes. */
export const RELEASES: ReleaseNote[] = [
  {
    id: "2026-12-30-spending",
    date: { fa: "۹ دی ۱۴۰۵", en: "30 December 2026" },
    title: { fa: "مدیریت هزینه با کتایون و اسکندر", en: "Spending plans with Katayoun and Eskandar" },
    items: [
      {
        fa: "در تنظیمات، مدیریت هزینه را فعال کنید و برای خرج‌های امروز تا آخر ماه سقف بگذارید.",
        en: "Turn on Spending plan in Settings and set a limit from today through the end of the month.",
      },
      {
        fa: "ماندهٔ بودجه را در صفحهٔ اصلی ببینید. اگر دوست داشتید، کتایون یا اسکندر با صدای فارسی نزدیک شدن به سقف را یادآوری می‌کند.",
        en: "See your remaining budget on the home screen. Choose Katayoun or Eskandar for optional spoken reminders in Persian.",
      },
      {
        fa: "هنگام ثبت یا ویرایش، می‌توانید خرجی را از بودجه کنار بگذارید. مبلغ آن همچنان در گزارش‌ها و ماندهٔ حساب لحاظ می‌شود.",
        en: "Exclude individual expenses from your plan when adding or editing them. They still count in reports and account balances.",
      },
    ],
  },
  {
    id: "2026-12-29-dongi-plus",
    date: { fa: "۸ دی ۱۴۰۵", en: "29 December 2026" },
    title: { fa: "گروه‌های دخل‌پلاس در دَنگی دُنگی", en: "DakhlPlus groups in Dongi Dongi" },
    items: [
      {
        fa: "کد QR کافه را در دَنگی دُنگی اسکن کنید و بدون ساخت حساب به گروه بپیوندید.",
        en: "Scan the cafe’s QR code in Dongi Dongi to join without an account.",
      },
      {
        fa: "برای گفتگو وارد حساب شوید یا با همان نامی که در گروه وارد کردید حساب بسازید. دیدن رسیدها و تقسیم صورت‌حساب به حساب نیاز ندارد.",
        en: "To chat, log in or sign up with the name you used to join. You can view receipts and split bills as a guest.",
      },
      {
        fa: "می‌توانید به هر تعداد گروه دخل‌پلاس بپیوندید و همچنان ۳ گروه شخصی بسازید.",
        en: "Join unlimited Plus groups and still create up to 3 personal groups.",
      },
    ],
  },
  {
    id: "2026-12-26-member-expenses",
    date: { fa: "۵ دی ۱۴۰۵", en: "26 December 2026" },
    title: { fa: "هر عضو گروه می‌تواند خرج ثبت کند", en: "Any group member can add an expense" },
    items: [
      {
        fa: "در دَنگی دُنگی، همهٔ اعضای گروه می‌توانند از بخش خرج‌ها هزینه ثبت کنند، نه فقط سازنده.",
        en: "In Dongi Dongi, every group member can add an expense, not only the creator.",
      },
      {
        fa: "سهم کسی که خرج را ثبت کرده تسویه حساب می‌شود. سازنده همچنان بقیهٔ سهم‌ها را تسویه می‌کند.",
        en: "The member who recorded the expense is marked settled. The creator still settles the other shares.",
      },
      {
        fa: "روی هر خرج نام پرداخت‌کننده دیده می‌شود.",
        en: "Each expense shows who paid.",
      },
    ],
  },
  {
    id: "2026-12-24-pwa-group-invites",
    date: { fa: "۳ دی ۱۴۰۵", en: "24 December 2026" },
    title: { fa: "ادامهٔ دعوت گروه در برنامهٔ نصب‌شده", en: "Continue group invites in installed Dakhl" },
    items: [
      {
        fa: "بعد از انتخاب «ورود و پیوستن» یا «ساخت حساب و پیوستن»، عضویت در گروه خودکار تکمیل می‌شود.",
        en: "Joining completes automatically after Log in and join or Create account and join.",
      },
      {
        fa: "دعوت کپی‌شده را در برنامه باز کنید. در آیفون و آیپد، راهنمای کپی دعوت و باز کردن نسخهٔ صفحهٔ اصلی در صفحهٔ دعوت آمده است.",
        en: "Open copied invites inside Dakhl. The invite page guides iPhone and iPad users through copying the link and opening the Home Screen app.",
      },
      {
        fa: "لینک‌های اشتراک‌گذاری از نشانی اصلی دخل استفاده می‌کنند و باز شدن در پنجرهٔ فعلی برنامه در مرورگرهای پشتیبانی‌شده تنظیم شده است.",
        en: "Shared links use Dakhl's production address, and supported browsers can open them in the existing installed-app window.",
      },
    ],
  },
  {
    id: "2026-12-24-background-notifications",
    date: { fa: "۳ دی ۱۴۰۵", en: "24 December 2026" },
    title: { fa: "اعلان پیام‌ها و یادآوری‌های دخل", en: "Messages and reminders with background notifications" },
    items: [
      {
        fa: "در تنظیمات، اعلان‌های این دستگاه را برای پیام‌های جدید گروه و سهم‌های پرداخت‌نشده فعال کنید.",
        en: "Enable device notifications in Settings for new group messages and unpaid expense shares.",
      },
      {
        fa: "یادآوری ثبت خرج روزانه و خبر نسخه‌های جدید هم قابل فعال‌کردن است. هر نوع اعلان را جداگانه انتخاب کنید.",
        en: "Choose daily expense reminders and release alerts, and customize each notification category.",
      },
      {
        fa: "با اجازهٔ اعلان، مرورگرهای پشتیبانی‌شده در زمان بسته بودن دخل هم اعلان می‌گیرند. در آیفون و آیپد، نسخهٔ صفحهٔ اصلی را باز کنید.",
        en: "Supported browsers can receive notifications while Dakhl is closed after permission is granted. On iPhone and iPad, use the Home Screen app.",
      },
    ],
  },
  {
    id: "2026-12-24-dongi-cards-onboarding",
    date: { fa: "۳ دی ۱۴۰۵", en: "24 December 2026" },
    title: { fa: "کارت‌های تسویه و راهنمای کامل‌تر", en: "Settlement cards and a fuller getting-started guide" },
    items: [
      {
        fa: "هر عضو گروه می‌تواند تا دو کارت با نام و نام خانوادگی صاحب کارت برای تسویه ثبت کند.",
        en: "Each group member can add up to two settlement cards with the cardholder's first and last names.",
      },
      {
        fa: "راهنمای شروع با توضیح گروه‌ها، تقسیم خرج، کارت‌ها، رسیدها و گفتگو کامل‌تر شده است.",
        en: "The getting-started guide now covers groups, expense splitting, settlement cards, receipts, and chat.",
      },
      {
        fa: "تصویر گروه‌ها و پروفایل‌ها هنگام بارگذاری جای‌نگهدار دارند و کادر فوکوس پنجره‌ها در موبایل برطرف شده است.",
        en: "Group and profile images have loading skeletons, and mobile dialogs open without a focus border.",
      },
    ],
  },
  {
    id: "2026-12-24-dongi-groups",
    date: { fa: "۳ دی ۱۴۰۵", en: "24 December 2026" },
    title: { fa: "دَنگی دُنگی گروه شد و گفتگو زوم نمی‌شود", en: "Dongi Dongi uses groups, and chat no longer zooms" },
    items: [
      {
        fa: "دَنگی دُنگی در صفحهٔ معرفی دخل آمده است.",
        en: "Dongi Dongi is introduced on the Dakhl landing page.",
      },
      {
        fa: "اگر پیام خوانده‌نشده داشته باشید، نشان آن روی دَنگی دُنگی در نوار پایین دیده می‌شود.",
        en: "Unread Dongi messages show a badge on Dongi Dongi in the bottom bar.",
      },
      {
        fa: "می‌توانید گروه را حذف کنید. گروه از فهرست شما کنار می‌رود.",
        en: "You can delete a group. It leaves your list.",
      },
      {
        fa: "به‌جای اتاق، نام این بخش گروه است.",
        en: "These spaces are now called groups.",
      },
      {
        fa: "لینک دعوت توضیح دارد و اگر گروه تصویر داشته باشد، همان تصویر در پیش‌نمایش لینک دیده می‌شود.",
        en: "An invite link includes a description, and the group image appears in the preview when the group has one.",
      },
      {
        fa: "در گفتگو، صفحه روی موبایل زوم نمی‌شود.",
        en: "On a phone, the chat page no longer zooms.",
      },
    ],
  },
  {
    id: "2026-12-24-input-zoom",
    date: { fa: "۳ دی ۱۴۰۵", en: "24 December 2026" },
    title: { fa: "انتخاب ورودی صفحه را بزرگ نمی‌کند", en: "Focusing a field no longer zooms the page" },
    items: [
      {
        fa: "وقتی داخل کادر پیام یا هر ورودی دیگری می‌نویسید، صفحه زوم نمی‌شود.",
        en: "Typing in the message box or any other field no longer zooms the page.",
      },
    ],
  },
  {
    id: "2026-12-24-dongi",
    date: { fa: "۳ دی ۱۴۰۵", en: "24 December 2026" },
    title: { fa: "دَنگی دُنگی برای خرج مشترک", en: "Dongi Dongi for shared expenses" },
    items: [
      {
        fa: "دَنگی دُنگی در نوار پایین اضافه شده. با شماره موبایل وارد شوید، گروه بسازید و با لینک دعوت دوستانتان را اضافه کنید.",
        en: "Dongi Dongi is on the bottom bar. Sign in with a mobile number, create a group, and invite friends with a link.",
      },
      {
        fa: "خرج، رسید و گفتگو داخل هر گروه ثبت می‌شود. مانده‌ها نشان می‌دهد چه کسی هنوز تسویه نکرده است.",
        en: "Each group keeps expenses, receipts, and chat. Balances show who has not settled yet.",
      },
      {
        fa: "دفتر روزانه و پس‌انداز همچنان روی همین دستگاه می‌ماند و برای دَنگی دُنگی فرستاده نمی‌شود.",
        en: "The daily ledger and savings stay on this device and are not sent for Dongi Dongi.",
      },
    ],
  },
  {
    id: "2026-12-22-receipt-ocr",
    date: { fa: "۱ دی ۱۴۰۵", en: "22 December 2026" },
    title: { fa: "رسید با رقم فارسی بهتر خوانده می‌شود", en: "Receipts with Persian digits read more clearly" },
    items: [
      {
        fa: "خواندن رسید رقم‌های فارسی را بهتر تشخیص می‌دهد. صفر فارسی دیگر به‌خاطر ریز بودن حذف نمی‌شود.",
        en: "Receipt reading now recognizes Persian digits more reliably. A small Persian zero is no longer dropped.",
      },
      {
        fa: "مبلغ، تاریخ، ساعت و شماره پیگیری رسید کارت‌به‌کارت، فیش کارتخوان و فاکتور از روی رقم‌های فارسی خوانده می‌شود.",
        en: "Amount, date, time, and tracking number are read from Persian digits on card-to-card receipts, POS slips, and invoices.",
      },
      {
        fa: "نوع رسید هم از روی واژه‌های فارسی، حتی اگر بعضی حرف‌ها بد خوانده شده باشند، تشخیص داده می‌شود. پیش از ثبت، مبلغ و تاریخ را بررسی کنید.",
        en: "The receipt type is recognized from Persian words even when some letters are misread. Review the amount and date before saving.",
      },
    ],
  },
  {
    id: "2026-12-22-sms-pwa",
    date: { fa: "۱ دی ۱۴۰۵", en: "22 December 2026" },
    title: { fa: "میان‌بر، دخلِ صفحهٔ اصلی را باز می‌کند", en: "The Shortcut opens Home Screen Dakhl" },
    items: [
      {
        fa: "لینک میان‌بر آیفون نسخهٔ ۱.۳ را نصب می‌کند. پیامک واریز، برداشت یا مانده دخلِ صفحهٔ اصلی را باز می‌کند، نه سافاری.",
        en: "The iPhone Shortcut link installs version 1.3. A deposit, withdrawal, or balance SMS opens Home Screen Dakhl, not Safari.",
      },
      {
        fa: "بعد از باز شدن دخل، «خواندن پیامک» را بزنید، جزئیات را ببینید و ثبت را تأیید کنید.",
        en: "When Dakhl opens, tap Read the SMS, review the details, and confirm to save.",
      },
      {
        fa: "اگر همان بانک از قبل در مانده‌ها باشد، فقط ماندهٔ همان بانک به‌روز می‌شود. بانک تازه به فهرست اضافه می‌شود.",
        en: "If that bank is already in the balances list, only that bank balance is updated. A new bank is added to the list.",
      },
    ],
  },
  {
    id: "2026-12-22-rebrand",
    date: { fa: "۱ دی ۱۴۰۵", en: "22 December 2026" },
    title: { fa: "ظاهر تازهٔ دخل", en: "A new look for Dakhl" },
    items: [
      {
        fa: "لوگوی تأییدشدهٔ دخل در اپ و صفحهٔ معرفی با رنگ نارنجی برند دیده می‌شود.",
        en: "The approved Dakhl wordmark appears in brand orange in the app and on the landing page.",
      },
      {
        fa: "رنگ‌ها به نارنجی، کرم گرم و زغالی تغییر کرده‌اند و تم روشن و تیره سر جایشان مانده‌اند.",
        en: "Colors now use orange, warm cream, and charcoal, and light and dark themes remain.",
      },
      {
        fa: "متن فارسی با فونت استعداد نمایش داده می‌شود.",
        en: "Persian text is shown in the Estedad typeface.",
      },
      {
        fa: "آیکون نصب و تصویرهای صفحهٔ معرفی هم با همین ظاهر تازه هماهنگ شده‌اند.",
        en: "The install icon and landing screenshots now match this new look.",
      },
    ],
  },
  {
    id: "2026-12-22-sms-automation",
    date: { fa: "۱ دی ۱۴۰۵", en: "22 December 2026" },
    title: { fa: "پیامک بانک، دخل را باز می‌کند", en: "Bank SMS opens Dakhl" },
    items: [
      {
        fa: "میان‌بر آیفون پیامک بانکی را روی همین گوشی نگه می‌دارد و دخلِ صفحهٔ اصلی را باز می‌کند.",
        en: "The iPhone Shortcut keeps the bank SMS on this phone and opens Home Screen Dakhl.",
      },
      {
        fa: "پیامک‌هایی مثل «پرید» و «کسر شد» دیگر بی‌صدا کنار گذاشته نمی‌شوند.",
        en: "Messages such as «پرید» and «کسر شد» are no longer dropped without opening Dakhl.",
      },
      {
        fa: "بعد از باز شدن دخل، «خواندن پیامک» را بزنید، جزئیات را ببینید و ثبت را تأیید کنید.",
        en: "When Dakhl opens, tap Read the SMS, review the details, and confirm to save.",
      },
      {
        fa: "واریز بلو، برداشت رُند، و خرید یا واریز سامان از روی متن پیامک خوانده می‌شود.",
        en: "Blu deposits, Blu round-ups, and Saman purchases or deposits are read from the message.",
      },
    ],
  },
  {
    id: "2026-12-21-landing-fresh",
    date: { fa: "۳۰ آذر ۱۴۰۵", en: "21 December 2026" },
    title: { fa: "چیدمان تازه‌های دخل", en: "New in Dakhl layout" },
    items: [
      {
        fa: "مبلغ و تاریخ نمونهٔ رسید در صفحهٔ اصلی در موبایل، تبلت و دسکتاپ کامل دیده می‌شوند.",
        en: "The sample receipt amount and date are fully visible on mobile, tablet, and desktop.",
      },
      {
        fa: "تومان، ریال و دلار را با دکمه‌های هم‌اندازه در نمونهٔ واحد پول انتخاب کنید.",
        en: "Select toman, rial, or dollar using evenly sized buttons in the currency demo.",
      },
      {
        fa: "لینک تنظیمات به‌روزرسانی در صفحهٔ اصلی، تنظیمات برنامه را باز می‌کند.",
        en: "The update settings link on the landing page opens the app settings.",
      },
    ],
  },
  {
    id: "2026-12-21-balance-total",
    date: { fa: "۳۰ آذر ۱۴۰۵", en: "21 December 2026" },
    title: { fa: "جمع مانده حساب‌ها", en: "Account balances total" },
    items: [
      {
        fa: "جمع آخرین مانده‌ها برابر مجموع همهٔ مانده‌های همین فهرست است.",
        en: "The latest balances total is the sum of every balance in this list.",
      },
      {
        fa: "ماندهٔ بدون حساب هم در این جمع می‌آید.",
        en: "A balance without an account is included in that total.",
      },
      {
        fa: "اگر چند مانده برای یک حساب ثبت شده باشد، فقط آخرین ماندهٔ همان حساب جمع زده می‌شود.",
        en: "If one account has several balances, only the latest balance for that account is added.",
      },
    ],
  },
  {
    id: "2026-12-21-balance-delete",
    date: { fa: "۳۰ آذر ۱۴۰۵", en: "21 December 2026" },
    title: { fa: "حذف مانده حساب", en: "Deleting an account balance" },
    items: [
      {
        fa: "با حذف مانده، آن حساب از فهرست مانده‌ها برداشته می‌شود.",
        en: "Deleting a balance removes that account from the balances list.",
      },
      {
        fa: "عدد همان مانده از جمع آخرین مانده‌ها کم می‌شود.",
        en: "The same amount is subtracted from the latest balances total.",
      },
      {
        fa: "تراکنش‌های مربوط به آن حساب سر جایشان می‌مانند.",
        en: "Transactions for that account stay in the ledger.",
      },
    ],
  },
  {
    id: "2026-12-21-balances-nav",
    date: { fa: "۳۰ آذر ۱۴۰۵", en: "21 December 2026" },
    title: { fa: "مانده حساب و دکمه افزودن", en: "Account balances and the add button" },
    items: [
      {
        fa: "مانده حساب را می‌توانید دستی اضافه، ویرایش یا حذف کنید. این کار تراکنش‌ها را تغییر نمی‌دهد.",
        en: "You can add, edit, or delete a reported balance yourself. Transactions stay the same.",
      },
      {
        fa: "توضیح مانده‌ها کنار عنوان آخرین مانده‌ها آمده است.",
        en: "The note about reported balances sits next to the latest balances heading.",
      },
      {
        fa: "دکمه افزودن وسط نوار پایین قرار گرفته است.",
        en: "The add button now sits in the middle of the bottom bar.",
      },
    ],
  },
  {
    id: "2026-12-20-receipt-currency",
    date: { fa: "۲۹ آذر ۱۴۰۵", en: "20 December 2026" },
    title: { fa: "رسید، واحد پول و به‌روزرسانی", en: "Receipts, currency, and updates" },
    items: [
      {
        fa: "عکس یا اسکرین‌شات رسید پرداخت را انتخاب کنید. مبلغ و تاریخ خوانده می‌شود و فقط بعد از بررسی شما ثبت می‌شود.",
        en: "Choose a payment receipt photo or screenshot. Amount and date are read, and nothing is saved until you review it.",
      },
      {
        fa: "واحد پول تنظیمات روی همهٔ مبلغ‌های دخل اعمال می‌شود. ریال و تومان بدون اعشار و با جداکننده هزارگان دیده می‌شوند.",
        en: "The settings currency applies to every amount in Dakhl. Rial and toman show as whole numbers with thousands separators.",
      },
      {
        fa: "اگر دلار را انتخاب کنید، مبلغ‌ها با قیمت روز دلار تبدیل می‌شوند. یورو دیگر در تنظیمات نیست.",
        en: "If you choose dollar, amounts convert with today's dollar price. Euro is no longer offered in settings.",
      },
      {
        fa: "بعد از هر به‌روزرسانی، فهرست تغییرات را می‌بینید و با دکمه به‌روزرسانی برنامه، دخل را تازه می‌کنید.",
        en: "After each update you see the change list, and the update button refreshes Dakhl to the latest version.",
      },
    ],
  },
];

export const CURRENT_RELEASE_ID = RELEASES[0].id;

export function readSeenReleaseId(): string | null {
  try {
    return localStorage.getItem(RELEASE_SEEN_KEY);
  } catch {
    return CURRENT_RELEASE_ID;
  }
}

export function hasSeenCurrentRelease() {
  return readSeenReleaseId() === CURRENT_RELEASE_ID;
}

export function markCurrentReleaseSeen() {
  try {
    localStorage.setItem(RELEASE_SEEN_KEY, CURRENT_RELEASE_ID);
  } catch {
    /* private mode */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(RELEASE_SEEN_EVENT));
}

/** First visit shows only the latest release. Later visits show every release newer than the last seen id. */
export function unseenReleases(seenId: string | null = readSeenReleaseId()): ReleaseNote[] {
  if (!seenId) return RELEASES.slice(0, 1);
  const index = RELEASES.findIndex((release) => release.id === seenId);
  if (index === 0) return [];
  if (index < 0) return RELEASES.slice(0, 1);
  return RELEASES.slice(0, index);
}
