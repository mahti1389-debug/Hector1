# 🤖 Military Power Bot

ربات تلگرامی کانال @MilitaryPower_Game

---

## ۱. نصب پیش‌نیازها

```bash
npm install
```

---

## ۲. تنظیم متغیرهای محیطی

فایل `.env.example` را کپی کنید:

```bash
cp .env.example .env
```

سپس مقادیر را پر کنید:

```env
TELEGRAM_BOT_TOKEN=توکن_ربات_از_BotFather
DATABASE_URL=postgresql://user:password@host:5432/dbname
```

---

## ۳. ساخت جدول دیتابیس

فقط یک‌بار اجرا کنید:

```bash
npm run migrate
```

---

## ۴. اجرای ربات

```bash
npm start
```

---

## راه‌اندازی روی Railway

1. repo را در GitHub آپلود کنید
2. در Railway → **New Project → Deploy from GitHub Repo**
3. یک سرویس **PostgreSQL** اضافه کنید (`DATABASE_URL` خودکار تنظیم می‌شود)
4. در **Variables** متغیر `TELEGRAM_BOT_TOKEN` را اضافه کنید
5. در **Settings → Deploy → Start Command** بنویسید: `npm start`
6. در Railway Shell یک‌بار `npm run migrate` بزنید

---

## دستورات ربات

| دستور | توضیح |
|-------|-------|
| `/start` | شروع ربات |
| `/admin` | پنل مدیریت — فقط ادمین |

## پنل ادمین

| دکمه | عملکرد |
|------|---------|
| ➕ ثبت بازیکن | بازیکن جدید با آیدی و کشور |
| 🗑 حذف بازیکن | حذف با آیدی |
| 👥 مشاهده بازیکنان | لیست همه با پرچم کشور |
| ✏️ ویرایش کشور | تغییر کشور یک بازیکن |
| 🟢/🔴 وضعیت ربات | روشن/خاموش کردن ربات |
