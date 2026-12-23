# دخل — فرانت‌اند

اپ Next.js دخل. دفتر روزانه، پس‌انداز، گزارش و تنظیمات بدون ورود کار می‌کنند و داده‌شان در IndexedDB همین مرورگر می‌ماند. بخش دنگی دنگی به بک‌اند محلی نیاز دارد.

## پیش‌نیاز

- Node.js نسخهٔ ۲۰.۹ یا جدیدتر
- برای دنگی دنگی: بک‌اند روی `http://127.0.0.1:4000`

## راه‌اندازی محلی

از ریشهٔ مخزن:

```bash
npm --prefix front install
cp front/.env.example front/.env.local
npm --prefix front run dev
```

اپ روی [http://localhost:3000](http://localhost:3000) باز می‌شود. خود دخل در [http://localhost:3000/app](http://localhost:3000/app) است.

برای باز کردن لوکال از `localhost` استفاده کنید. روی این پروژه `127.0.0.1:3000` ممکن است صفحهٔ خالی نشان دهد.

اگر بک‌اند جای دیگری است، در `front/.env.local` مقدار `DAKHL_BACKEND_URL` را عوض کنید. پیش‌فرض `http://127.0.0.1:4000` است.

صفحهٔ ادمین: [http://localhost:3000/admin](http://localhost:3000/admin)

## اجرای هم‌زمان با بک‌اند

بک‌اند را طبق [`back/README.md`](../back/README.md) بالا بیاورید، بعد فرانت را اجرا کنید.

از ریشهٔ مخزن هم می‌توان هر دو را با هم اجرا کرد:

```bash
npm --prefix front install
npm --prefix back install
npm run db:setup
npm run dev
```

## دستورهای دیگر

```bash
npm --prefix front run build
npm --prefix front start
npm --prefix front test
npm --prefix front run typecheck
npm --prefix front run lint
npm --prefix front run test:e2e
```

تست واحد به Node 22 نیاز دارد. تست انتها‌به‌انتها سرور تولید را روی `127.0.0.1:3001` بالا می‌آورد.

## موتور رسید

خواندن تصویر رسید به سرویس جدا در `receipt-engine/` وابسته است. اگر آن سرویس خاموش باشد، بقیهٔ دخل کار می‌کند و ورود دستی پیشنهاد می‌شود. راهنمای اجرا در [`receipt-engine/README.md`](../receipt-engine/README.md) است.
