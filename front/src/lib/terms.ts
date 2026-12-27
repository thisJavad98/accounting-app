import type { Locale } from "./types";

export const TERMS_VERSION = "2026-12-26";

export function needsTermsAcceptance(user: { termsAccepted?: boolean } | null | undefined) {
  return Boolean(user) && user?.termsAccepted !== true;
}

export function isDongiPath(pathname: string) {
  return pathname === "/app/dong" || pathname.startsWith("/app/dong/");
}

export type TermsSection = {
  id: string;
  title: string;
  paragraphs: string[];
  items?: string[];
};

export type TermsDocument = {
  title: string;
  updated: string;
  intro: string[];
  sections: TermsSection[];
};

const fa: TermsDocument = {
  title: "قوانین و مقررات استفاده از دخل",
  updated: "آخرین به‌روزرسانی: ۵ دی ۱۴۰۵",
  intro: [
    "این سند قرارداد استفاده از برنامهٔ دخل و خدمات وابسته به آن، از جمله دفتر روزانه، گزارش‌ها، پس‌انداز و بخش دَنگی دُنگی است. دخل یک ابزار ثبت و نمایش اطلاعات است و بانک، مؤسسهٔ مالی، درگاه پرداخت، مشاور حقوقی، مشاور مالی یا پیام‌رسان عمومی نیست.",
    "با ساخت حساب دَنگی دُنگی، ورود به حساب، یا ادامهٔ استفاده از بخش‌هایی که به حساب نیاز دارند، اعلام می‌کنید این قوانین را خوانده‌اید، فهمیده‌اید و می‌پذیرید. اگر نمی‌پذیرید، نباید حساب بسازید یا از خدمات حساب‌دار استفاده کنید. دفتر روزانه بدون حساب روی همین دستگاه کار می‌کند و ساخت حساب فقط برای دَنگی دُنگی و پروفایل لازم است.",
  ],
  sections: [
    {
      id: "provider",
      title: "۱. ارائه‌دهنده و پذیرش",
      paragraphs: [
        "ارائه‌دهندهٔ خدمت، دارنده و بهره‌بردار برنامهٔ دخل است. نشانی عمومی خدمت همان مبدأیی است که برنامه از آن در دسترس قرار می‌گیرد.",
        "ساخت حساب پس از نمایش اطلاعیهٔ پذیرش، به‌منزلهٔ پذیرش این قوانین است. کاربران قبلی که نسخهٔ جاری قوانین را نپذیرفته‌اند، هنگام ورود به دَنگی دُنگی باید آن را در پنجرهٔ تمام‌صفحه تأیید کنند. استفاده از حساب پس از ساخت نیز به معنای پذیرش نسخهٔ جاری قوانین است، مگر اینکه قانون ترتیب دیگری مقرر کرده باشد.",
        "اگر از طرف شخص دیگری حساب می‌سازید، باید اختیار قانونی این کار را داشته باشید و همان شخص نیز این قوانین را بپذیرد.",
      ],
    },
    {
      id: "eligibility",
      title: "۲. اهلیت و حساب کاربری",
      paragraphs: [
        "ساخت حساب و استفاده از دَنگی دُنگی فقط برای کسی مجاز است که طبق قوانین جمهوری اسلامی ایران اهلیت انجام معامله و پذیرش این قرارداد را دارد. اگر زیر سن قانونی هستید، استفاده از حساب فقط با رضایت و نظارت ولی یا قیم قانونی مجاز است و مسئولیت استفاده با همان ولی یا قیم است.",
        "شمارهٔ موبایل، نام نمایشی و رمز عبور باید درست، متعلق به خودتان، و غیرگمراه‌کننده باشد. حق ندارید حساب دیگری را بدون اجازه به کار ببرید، هویت جعلی بسازید، یا حساب را بفروشید و واگذار کنید.",
        "حفظ رمز و دستگاه با خود شماست. هر فعالیتی که با حساب شما انجام شود، تا وقتی خلاف آن ثابت نشده، به شما نسبت داده می‌شود. اگر احتمال سوءاستفاده می‌دهید، باید فوراً رمز را عوض کنید یا از حساب خارج شوید و موضوع را از راه‌های اعلام‌شده اطلاع دهید.",
        "دخل می‌تواند برای حفظ امنیت، جلوگیری از تقلب، یا رعایت قانون، ساخت حساب را رد کند، ورود را محدود کند، یا حساب را معلق یا مسدود کند.",
      ],
    },
    {
      id: "service",
      title: "۳. شرح خدمت و محدودیت آن",
      paragraphs: [
        "دفتر روزانه، گزارش‌ها، پس‌انداز، خواندن پیامک بانکی و بررسی رسید روی همین دستگاه انجام می‌شود. دخل به حساب بانکی شما وصل نمی‌شود، پیامک را از طرف شما ارسال نمی‌کند، و مبلغی را جابه‌جا نمی‌کند.",
        "دَنگی دُنگی برای ثبت گروه، گفتگو، خرج مشترک، سهم اعضا و شمارهٔ کارت جهت تسویه است. ثبت خرج، نمایش مانده، یا علامت تسویه به معنای پرداخت واقعی پول نیست. انتقال وجه، اگر انجام شود، خارج از دخل و بین خود کاربران یا از طریق بانک و ابزار پرداخت خودشان است.",
        "اعداد، تاریخ‌ها، تشخیص بانک از روی شمارهٔ کارت، پیشنهاد دسته‌بندی، و خروجی خواندن پیامک یا رسید ممکن است ناقص یا نادرست باشد. پیش از ثبت یا پرداخت باید خودتان بررسی کنید. دخل نتیجهٔ هیچ پرداخت، طلب، یا اختلاف مالی بین کاربران را تضمین نمی‌کند.",
        "خدمت ممکن است به‌خاطر نگهداری، اختلال شبکه، محدودیت میزبانی، یا تغییر فنی موقتاً قطع شود. دخل تعهد نمی‌کند خدمت همیشه بدون وقفه، بدون خطا، یا روی همهٔ دستگاه‌ها در دسترس باشد.",
      ],
    },
    {
      id: "local-data",
      title: "۴. داده‌های شخصی و داده‌های دَنگی دُنگی",
      paragraphs: [
        "تراکنش‌ها، مانده‌ها، دارایی‌ها، متن پیامک و فایل پشتیبان دفتر شخصی روی دستگاه شما می‌ماند و برای کار دفتر روزانه به سرور دخل فرستاده نمی‌شود. حفظ نسخهٔ پشتیبان و امنیت دستگاه با خود شماست. پاک شدن حافظهٔ مرورگر، تعویض دستگاه، یا حذف برنامه می‌تواند دادهٔ محلی را از بین ببرد.",
        "برای دَنگی دُنگی، اطلاعاتی مثل شمارهٔ موبایل، نام نمایشی، تصویر پروفایل، عضویت گروه، پیام‌ها، خرج‌ها، سهم‌ها، وضعیت تسویه، شمارهٔ کارت اعلام‌شده در گروه، و تصویر رسید گروه روی سرور نگهداری می‌شود تا اعضا و مدیر سامانه بتوانند خدمت را ببینند و اداره کنند.",
        "اعضای یک گروه محتوای همان گروه را می‌بینند. شمارهٔ کارت را فقط برای تسویهٔ همان گروه وارد کنید و اطلاعات کارت یا رمز دیگران را منتشر نکنید. مدیر سامانه برای پشتیبانی، امنیت، رسیدگی به تخلف و ادارهٔ خدمت به داده‌های سمت سرور دسترسی دارد. دفتر شخصی شما در پنل مدیریت نمایش داده نمی‌شود.",
      ],
    },
    {
      id: "conduct",
      title: "۵. قواعد استفاده و محتوای کاربران",
      paragraphs: [
        "شما مسئول همهٔ محتوایی هستید که در دخل وارد، ارسال، بارگذاری یا منتشر می‌کنید؛ از جمله نام نمایشی، تصویر پروفایل، نام و توضیح گروه، پیام گفتگو، پاسخ، خرج، رسید، و شمارهٔ کارت.",
        "استفاده از دخل باید قانونی، محترمانه، و محدود به کاربرد شخصی و گروهیِ اعلام‌شده باشد. انجام یا زمینه‌سازی هر یک از موارد زیر ممنوع است:",
      ],
      items: [
        "گفتگو، انتشار یا هماهنگی محتوای سیاسی، جناحی، انتخاباتی، یا تبلیغ و تخریب اشخاص و گروه‌های سیاسی در گفتگوی دَنگی دُنگی یا هر بخش دیگر خدمت.",
        "محتوای جنسی، مستهجن، مبتذل، پیشنهاد رابطهٔ جنسی، یا هر محتوایی که با عفت عمومی و قوانین مربوط به اخلاق و حریم جنسی مغایرت دارد.",
        "محتوای مربوط به کودک یا نوجوان با ماهیت جنسی، استثمارگرانه، یا سوءاستفاده‌جویانه؛ این مورد مطلقاً ممنوع است.",
        "توهین، تهدید، افترا، آزار، تعقیب، نفرت‌پراکنی، تبعیض، یا نقض حیثیت و حریم خصوصی دیگران.",
        "خشونت، آموزش یا تشویق آسیب بدنی، تروریسم، یا هر فعالیت مجرمانه.",
        "کلاهبرداری، فیشینگ، درخواست رمز، کد یک‌بارمصرف، اطلاعات بانکی دیگران، یا هدایت کاربر به پرداخت خارج از تسویهٔ مشروع گروه.",
        "ارسال هرزنامه، پیام تکراری آزاردهنده، تبلیغ ناخواسته، بدافزار، یا تلاش برای اخلال در خدمت.",
        "نقض حق نشر، علامت تجاری، یا سایر حقوق اشخاص ثالث.",
        "دور زدن محدودیت حساب، نفوذ به حساب یا سامانه، جمع‌آوری خودکار داده، یا مهندسی معکوس خارج از موارد مجاز قانون.",
        "استفاده از دخل برای پول‌شویی، قمار، یا هر فعالیتی که طبق قانون ایران ممنوع است.",
        "قراردادن اطلاعات شخصی، مالی یا تصویری دیگران بدون مجوز قانونی یا رضایت معتبر.",
      ],
    },
    {
      id: "groups",
      title: "۶. گروه‌ها، خرج مشترک و تسویه",
      paragraphs: [
        "سازندهٔ گروه و اعضای گروه خودشان افراد را دعوت می‌کنند و محتوای گروه را می‌سازند. دخل طرف قرارداد مالی بین اعضا نیست و ضامن پرداخت سهم، بازپرداخت، یا صحت طلب و بدهی اعلام‌شده نیست.",
        "ثبت خرج یعنی ثبت‌کننده اعلام می‌کند مبلغی را پرداخته یا ثبت کرده است. سهم ثبت‌کننده می‌تواند از ابتدا تسویه‌شده نمایش داده شود و سازندهٔ گروه وضعیت سهم دیگران را ثبت کند. این وضعیت فقط یک یادداشت داخل برنامه است.",
        "اگر بین اعضا دربارهٔ مبلغ، عضویت، کارت، یا تسویه اختلاف پیش بیاید، حل اختلاف با خود اعضاست. دخل داور، ضامن، یا نمایندهٔ هیچ‌یک از طرفین نیست و الزامی به ورود در اختلاف خصوصی کاربران ندارد.",
        "حذف گروه از فهرست اعضا به معنای پاک شدن فوری همهٔ سوابق سرور نیست. سوابق ممکن است برای امنیت، رسیدگی به تخلف، یا الزام قانونی نگهداری شود.",
      ],
    },
    {
      id: "moderation",
      title: "۷. نظارت، گزارش تخلف و اقدام اجرایی",
      paragraphs: [
        "دخل می‌تواند محتوای سمت سرور را برای رسیدگی به گزارش، حفظ امنیت، یا اجرای این قوانین بررسی کند. این بررسی تعهد به پایش دائمی همهٔ گفتگوها نیست.",
        "در صورت نقض این قوانین یا قانون، دخل می‌تواند بدون اطلاع قبلی محتوا را پنهان یا حذف کند، دعوت یا گروه را محدود کند، حساب را معلق یا مسدود کند، و در موارد قانونی اطلاعات لازم را در اختیار مراجع صالح بگذارد.",
        "کاربر می‌تواند تخلف را از راه‌های ارتباطی اعلام‌شده در برنامه یا صفحهٔ معرفی گزارش کند. گزارش خلاف واقع یا تکراریِ آزاردهنده نیز تخلف است.",
      ],
    },
    {
      id: "ip",
      title: "۸. مالکیت فکری",
      paragraphs: [
        "نام دخل، نشان، طراحی، نرم‌افزار و محتوای متعلق به ارائه‌دهنده در اختیار همان ارائه‌دهنده می‌ماند. این قوانین فقط مجوز محدود، غیرانحصاری، غیرقابل‌انتقال و قابل‌لغو برای استفادهٔ شخصی از خدمت می‌دهد.",
        "مالکیت محتوای خودتان با شما می‌ماند. با ارسال محتوا در دَنگی دُنگی، به دخل اجازه می‌دهید همان محتوا را برای نمایش به اعضای گروه، پشتیبان‌گیری خدمت، امنیت، و رسیدگی به تخلف نگهداری و پردازش کند. این اجازه تا وقتی محتوا یا حساب طبق قانون و این مقررات نگهداری می‌شود ادامه دارد.",
      ],
    },
    {
      id: "disclaimer",
      title: "۹. سلب مسئولیت",
      paragraphs: [
        "خدمت «همان‌گونه که هست» و «در حد دسترس» ارائه می‌شود. تا جایی که قانون اجازه دهد، دخل دربارهٔ بی‌نقص بودن، مناسب بودن برای مقصود خاص، صحت محاسبات واردشده توسط کاربر، در دسترس بودن همیشگی، یا نتیجهٔ تسویه بین اعضا تضمینی نمی‌دهد.",
        "دخل مسئول تصمیم مالی شما، متن پیامکی که خودتان وارد کرده‌اید، رسید بررسی‌نشده، یا پرداختی که خارج از برنامه انجام داده‌اید نیست.",
        "پیوند یا ابزار شخص ثالث، مثل فروشگاه برنامه یا میانبر سیستم‌عامل، تابع شرایط همان شخص ثالث است.",
      ],
    },
    {
      id: "liability",
      title: "۱۰. محدودیت مسئولیت",
      paragraphs: [
        "تا حداکثر حدی که قوانین لازم‌الاجرا اجازه می‌دهد، ارائه‌دهندهٔ دخل، مدیران و عوامل او در برابر خسارت غیرمستقیم، تبعی، عدم‌النفع، از دست رفتن دادهٔ محلی، اختلاف مالی بین کاربران، محتوای تولیدشده توسط کاربران، یا اقدام اشخاص ثالث مسئول نیستند.",
        "اگر با وجود این محدودیت مسئولیتی متوجه ارائه‌دهنده شود، سقف مسئولیت بابت همان ادعا از مجموع مبلغی که کاربر بابت همان خدمت در سه ماه پیش از ادعا پرداخته بیشتر نخواهد بود. اگر خدمت بدون دریافت وجه ارائه شده باشد، مسئولیت پولی جز در موارد الزامی قانون منتفی است.",
        "هیچ بندی از این قوانین مسئولیتی را که قانوناً قابل اسقاط یا محدود کردن نیست، از بین نمی‌برد؛ از جمله مسئولیت ناشی از تقلب یا تقصیر عمدی، در حدودی که قانون همان را غیرقابل اسقاط بداند.",
      ],
    },
    {
      id: "indemnity",
      title: "۱۱. جبران خسارت و بر عهده گرفتن مسئولیت محتوا",
      paragraphs: [
        "شما متعهد می‌شوید دخل، مدیر سامانه و عوامل آن را در برابر ادعا، خسارت، جریمه، هزینه و حق‌الوکالهٔ ناشی از موارد زیر مصون بدارید و جبران کنید: محتوای شما، نقض این قوانین، نقض قانون، نقض حق دیگری، اختلاف شما با اعضای گروه، یا استفادهٔ غیرمجاز از حساب شما به‌خاطر کوتاهی در حفظ رمز یا دستگاه.",
        "مسئولیت گفتگو، تصویر، شمارهٔ کارت، مبلغ خرج، و هر محتوایی که کاربر ساخته یا فرستاده با همان کاربر است. دخل ناشر حرفه‌ای محتوای کاربران نیست و محتوای دَنگی دُنگی را پیش از نمایش تأیید ماهوی نمی‌کند، مگر در حد رسیدگی موردی به گزارش یا الزام قانونی.",
        "این تعهد جبران، مسئولیت شخصی شما در برابر زیان‌دیده یا مراجع قانونی را از بین نمی‌برد و فقط رابطهٔ شما با ارائه‌دهنده را مشخص می‌کند.",
      ],
    },
    {
      id: "suspension",
      title: "۱۲. تعلیق، مسدودی و پایان استفاده",
      paragraphs: [
        "می‌توانید استفاده از حساب را متوقف کنید و از حساب خارج شوید. درخواست حذف داده‌های سمت سرور، در حدود امکانات فنی و الزامات نگهداری قانونی، از راه‌های ارتباطی خدمت قابل طرح است.",
        "دخل می‌تواند در صورت نقض مقررات، خطر امنیتی، درخواست مرجع صالح، یا توقف خدمت، دسترسی را محدود یا قطع کند. پس از مسدودی، ممکن است بخشی از سوابق برای دفاع از حق، رسیدگی به تخلف، یا تکلیف قانونی باقی بماند.",
      ],
    },
    {
      id: "changes",
      title: "۱۳. تغییر قوانین",
      paragraphs: [
        "دخل می‌تواند این قوانین را به‌روز کند. نسخهٔ جاری همیشه در همین صفحه منتشر می‌شود و تاریخ به‌روزرسانی بالای صفحه می‌آید. اگر تغییر اساسی باشد، پذیرش دوباره در ساخت حساب یا ادامهٔ استفاده، طبق همین صفحه، مبنای نسخهٔ جدید است.",
        "اگر پس از انتشار نسخهٔ جدید به استفادهٔ حساب‌دار ادامه دهید، همان نسخه بر استفادهٔ بعدی حاکم است، مگر قانون رضایت جداگانه بخواهد.",
      ],
    },
    {
      id: "law",
      title: "۱۴. قانون حاکم و حل اختلاف",
      paragraphs: [
        "این قوانین تابع قوانین جمهوری اسلامی ایران است. اختلاف ناشی از این قرارداد یا استفاده از خدمت، ابتدا با گفتگو از راه‌های ارتباطی خدمت پیگیری می‌شود. اگر حل نشد، مرجع صالح قضایی ایران به آن رسیدگی می‌کند.",
        "اگر بخشی از این قوانین بی‌اعتبار شناخته شود، بقیهٔ بخش‌ها معتبر می‌ماند. تأخیر در اجرای یک حق به معنای اسقاط آن حق نیست.",
        "نسخهٔ فارسی این سند ملاک تفسیر است. ترجمهٔ انگلیسی برای فهم بیشتر است و در تعارض، متن فارسی مقدم است.",
      ],
    },
    {
      id: "contact",
      title: "۱۵. ارتباط",
      paragraphs: [
        "برای پرسش دربارهٔ این قوانین، گزارش تخلف، یا درخواست مربوط به حساب، از مسیرهای ارتباطی اعلام‌شده در برنامه یا صفحهٔ معرفی دخل استفاده کنید. این صفحه جایگزین مشاورهٔ حقوقی شخصی برای پروندهٔ خاص نیست.",
      ],
    },
  ],
};

const en: TermsDocument = {
  title: "Dakhl Terms and Conditions",
  updated: "Last updated: 26 December 2026",
  intro: [
    "These terms govern use of Dakhl and its related features, including the daily ledger, reports, savings, and Dongi Dongi. Dakhl is a recording and display tool. It is not a bank, financial institution, payment gateway, legal adviser, financial adviser, or public messenger.",
    "By creating a Dongi Dongi account, signing in, or continuing to use account features, you confirm that you have read, understood, and accepted these terms. If you do not accept them, do not create an account or use account features. The daily ledger works on this device without an account. An account is required only for Dongi Dongi and the profile.",
  ],
  sections: [
    {
      id: "provider",
      title: "1. Provider and acceptance",
      paragraphs: [
        "The service provider is the holder and operator of Dakhl. The public address of the service is the origin from which the app is made available.",
        "Creating an account after the acceptance notice is displayed means you accept these terms. Existing users who have not accepted the current terms must confirm them in the full-screen prompt when opening Dongi Dongi. Continued use of an account also means acceptance of the current terms, unless applicable law requires a different form of consent.",
        "If you create an account for someone else, you must have legal authority to do so, and that person must also accept these terms.",
      ],
    },
    {
      id: "eligibility",
      title: "2. Capacity and accounts",
      paragraphs: [
        "You may create an account and use Dongi Dongi only if you have legal capacity under the laws of the Islamic Republic of Iran to enter this agreement. If you are under the legal age, use is allowed only with the consent and supervision of a parent or legal guardian, who remains responsible for that use.",
        "Your mobile number, display name, and password must be accurate, yours, and not misleading. You may not use another person’s account without permission, create a false identity, or sell or transfer an account.",
        "You are responsible for your password and device. Activity through your account is attributed to you unless the contrary is shown. If you suspect misuse, change the password or sign out and report it through the published contact paths.",
        "Dakhl may refuse registration, limit sign-in, or suspend or block an account to protect security, prevent fraud, or comply with law.",
      ],
    },
    {
      id: "service",
      title: "3. The service and its limits",
      paragraphs: [
        "The daily ledger, reports, savings, bank SMS reading, and receipt review happen on this device. Dakhl does not connect to your bank account, send SMS for you, or move money.",
        "Dongi Dongi is for groups, chat, shared expenses, member shares, and card numbers used for settlement. Recording an expense, showing a balance, or marking a share settled is not a real payment. Any transfer of money happens outside Dakhl, between users or through their own bank or payment tools.",
        "Amounts, dates, bank detection from a card number, category suggestions, and SMS or receipt reading can be incomplete or wrong. Check them yourself before saving or paying. Dakhl does not guarantee any payment, claim, or financial dispute between users.",
        "The service may pause for maintenance, network failure, hosting limits, or technical change. Dakhl does not promise uninterrupted, error-free, or universal availability.",
      ],
    },
    {
      id: "local-data",
      title: "4. Personal data and Dongi Dongi data",
      paragraphs: [
        "Personal transactions, balances, assets, SMS text, and ledger backups stay on your device and are not sent to the Dakhl server for daily-ledger use. You are responsible for backups and device security. Clearing browser storage, changing device, or removing the app can erase local data.",
        "For Dongi Dongi, the server stores data such as mobile number, display name, profile photo, group membership, messages, expenses, shares, settlement state, card numbers entered in a group, and group receipt images, so members and the service admin can use and operate the service.",
        "Members of a group can see that group’s content. Enter a card number only for settlement in that group, and do not publish another person’s card or password. The service admin can access server-side data for support, security, abuse handling, and operation. Your personal ledger is not shown in the admin panel.",
      ],
    },
    {
      id: "conduct",
      title: "5. Acceptable use and user content",
      paragraphs: [
        "You are responsible for all content you enter, send, upload, or publish in Dakhl, including display name, profile photo, group name and description, chat messages, replies, expenses, receipts, and card numbers.",
        "Use of Dakhl must be lawful, respectful, and limited to the personal and group purposes described here. The following are prohibited:",
      ],
      items: [
        "Political, factional, or electoral chat, publishing, campaigning, or attacks on political persons or groups in Dongi Dongi chat or any other part of the service.",
        "Sexual, obscene, or indecent content, sexual solicitation, or any content that violates public morality or laws on sexual privacy and decency.",
        "Any sexual, exploitative, or abusive content involving a child or minor. This is strictly forbidden.",
        "Insults, threats, defamation, harassment, stalking, hate speech, discrimination, or violation of another person’s dignity or privacy.",
        "Violence, instruction or encouragement of bodily harm, terrorism, or any criminal activity.",
        "Fraud, phishing, requests for passwords, one-time codes, or another person’s banking details, or steering a user to pay outside legitimate group settlement.",
        "Spam, repeated harassing messages, unsolicited advertising, malware, or attempts to disrupt the service.",
        "Infringement of copyright, trademark, or other third-party rights.",
        "Bypassing account limits, breaking into an account or system, automated scraping, or reverse engineering beyond what law allows.",
        "Using Dakhl for money laundering, gambling, or any activity prohibited by Iranian law.",
        "Posting another person’s personal, financial, or image data without legal authority or valid consent.",
      ],
    },
    {
      id: "groups",
      title: "6. Groups, shared expenses, and settlement",
      paragraphs: [
        "The group creator and members invite people and create group content themselves. Dakhl is not a party to any financial arrangement between members and does not guarantee payment of a share, repayment, or the accuracy of a stated debt.",
        "Recording an expense means the recorder states that an amount was paid or recorded. The recorder’s share may appear settled from the start, and the group creator may record the status of other shares. That status is only a note inside the app.",
        "If members disagree about an amount, membership, card, or settlement, they must resolve it themselves. Dakhl is not an arbitrator, guarantor, or representative of either side and is not obliged to enter a private dispute.",
        "Removing a group from members’ lists does not mean every server record is erased at once. Records may be kept for security, abuse handling, or a legal duty.",
      ],
    },
    {
      id: "moderation",
      title: "7. Moderation, reports, and enforcement",
      paragraphs: [
        "Dakhl may review server-side content to handle a report, protect security, or enforce these terms. That review is not a duty to monitor every conversation continuously.",
        "If these terms or the law are broken, Dakhl may hide or delete content, limit an invite or group, suspend or block an account, and disclose required information to competent authorities, without prior notice where the law allows.",
        "You may report a violation through the contact paths in the app or on the introduction page. A false or repeatedly harassing report is itself a violation.",
      ],
    },
    {
      id: "ip",
      title: "8. Intellectual property",
      paragraphs: [
        "The Dakhl name, mark, design, software, and provider content remain with the provider. These terms grant only a limited, non-exclusive, non-transferable, revocable permission to use the service personally.",
        "You keep ownership of your own content. By sending content in Dongi Dongi, you allow Dakhl to store and process it to show it to group members, operate the service, protect security, and handle violations. That permission lasts while the content or account is kept under law and these terms.",
      ],
    },
    {
      id: "disclaimer",
      title: "9. Disclaimer",
      paragraphs: [
        "The service is provided “as is” and “as available”. To the extent the law allows, Dakhl gives no warranty that it is error-free, fit for a particular purpose, that user-entered calculations are correct, that it will always be available, or that settlement between members will succeed.",
        "Dakhl is not responsible for your financial decision, SMS text you entered, an unreviewed receipt, or a payment made outside the app.",
        "Third-party links or tools, such as an app store or an operating-system shortcut, are governed by that third party’s terms.",
      ],
    },
    {
      id: "liability",
      title: "10. Limitation of liability",
      paragraphs: [
        "To the maximum extent permitted by mandatory law, Dakhl, its operator, and its agents are not liable for indirect or consequential loss, lost profit, loss of local data, financial disputes between users, user-generated content, or acts of third parties.",
        "If liability still arises despite this limit, it will not exceed the amount the user paid for the same service in the three months before the claim. If the service was provided without a fee, monetary liability is excluded except where law requires otherwise.",
        "Nothing in these terms removes liability that cannot legally be excluded or limited, including liability for fraud or wilful misconduct to the extent the law treats it as non-waivable.",
      ],
    },
    {
      id: "indemnity",
      title: "11. Indemnity and responsibility for content",
      paragraphs: [
        "You agree to indemnify and hold Dakhl, the service admin, and their agents harmless from claims, losses, fines, costs, and reasonable legal fees arising from your content, a breach of these terms, a breach of law, a violation of another person’s rights, a dispute with group members, or unauthorized use of your account caused by failure to protect your password or device.",
        "Chat, images, card numbers, expense amounts, and any content a user creates or sends remain that user’s responsibility. Dakhl is not a professional publisher of user content and does not approve Dongi Dongi content on the merits before display, except when handling a specific report or a legal duty.",
        "This indemnity does not remove your own responsibility toward an injured person or a competent authority. It only allocates responsibility between you and the provider.",
      ],
    },
    {
      id: "suspension",
      title: "12. Suspension, blocking, and ending use",
      paragraphs: [
        "You may stop using the account and sign out. A request to delete server-side data may be made through the service contact paths, within technical limits and legal retention duties.",
        "Dakhl may limit or end access for a breach, a security risk, an order of a competent authority, or discontinuation of the service. After a block, some records may remain to defend a right, handle abuse, or meet a legal duty.",
      ],
    },
    {
      id: "changes",
      title: "13. Changes to these terms",
      paragraphs: [
        "Dakhl may update these terms. The current version is always published on this page, with the update date at the top. If a change is material, acceptance at account creation or continued use, as described here, applies to the new version.",
        "If you continue using account features after a new version is published, that version governs later use, unless the law requires separate consent.",
      ],
    },
    {
      id: "law",
      title: "14. Governing law and disputes",
      paragraphs: [
        "These terms are governed by the laws of the Islamic Republic of Iran. A dispute arising from this agreement or use of the service should first be raised through the service contact paths. If it is not resolved, the competent courts of Iran will hear it.",
        "If one part of these terms is held invalid, the rest remains in effect. Delay in enforcing a right is not a waiver of that right.",
        "The Persian text controls interpretation. The English text is provided for convenience and yields to the Persian text if they conflict.",
      ],
    },
    {
      id: "contact",
      title: "15. Contact",
      paragraphs: [
        "For questions about these terms, a violation report, or an account request, use the contact paths published in the app or on the Dakhl introduction page. This page is not personal legal advice for a specific case.",
      ],
    },
  ],
};

export const termsByLocale: Record<Locale, TermsDocument> = { fa, en };
