# دخل — بک‌اند

API اکسپرس برای حساب کاربری و دنگی دنگی. دفتر مالی شخصی روی همین سرور ذخیره نمی‌شود و در IndexedDB مرورگر می‌ماند.

ورود فقط برای دنگی دنگی، پروفایل و APIهای مربوط لازم است.

## پیش‌نیاز

- Node.js نسخهٔ ۲۰.۹ یا جدیدتر
- PostgreSQL در حال اجرا روی `127.0.0.1:5432`

## راه‌اندازی محلی

از ریشهٔ مخزن:

```bash
createdb dakhl
cp back/.env.example back/.env
npm --prefix back install
npm --prefix back run db:setup
npm --prefix back run dev
```

اگر پایگاه `dakhl` از قبل ساخته شده، `createdb dakhl` را دوباره اجرا نکنید.

اگر `DATABASE_URL` در `back/.env` کاربر یا رمز می‌خواهد، همان را در فایل بگذارید. مقدار پیش‌فرض این است:

```text
postgres://127.0.0.1:5432/dakhl
```

سرور روی `http://127.0.0.1:4000` گوش می‌دهد.

سلامت سرویس:

```bash
curl http://127.0.0.1:4000/health
```

پاسخ موفق: `{"ok":true}`

## متغیرهای محیطی

فایل نمونه: `back/.env.example`

| متغیر | نقش |
| --- | --- |
| `DATABASE_URL` | اتصال PostgreSQL |
| `PORT` | پورت API، پیش‌فرض `4000` |
| `SESSION_SECRET` | امضای نشست |
| `ADMIN_PHONE` و `ADMIN_PASSWORD` | ورود پنل ادمین |
| `UPLOAD_DIR` | پوشهٔ فایل‌های دنگی، پیش‌فرض `./uploads` |
| `CORS_ORIGIN` | مبدأ مجاز فرانت، پیش‌فرض `http://localhost:3000` |

`back/.env` را در گیت نگذارید.

## دستورهای دیگر

```bash
npm --prefix back start
npm --prefix back test
npm --prefix back run typecheck
```

فرانت باید جدا اجرا شود. راهنمای آن در [`front/README.md`](../front/README.md) است.

برای اجرای هم‌زمان فرانت و بک از ریشه:

```bash
npm run db:setup
npm run dev
```
