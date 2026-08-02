import { eq } from "drizzle-orm";
import { db, botPlayersTable } from "./db.js";

const BOT_TOKEN = process.env["TELEGRAM_BOT_TOKEN"];
const CHANNEL = "@MilitaryPower_Game";
const ADMIN_USERNAME = "khode_hector1";
const MAX_STATEMENT_MEDIA_BYTES = 2 * 1024 * 1024;
const MAX_STATEMENT_CHARACTERS = 560;
const MIN_STATEMENT_CHARS = 182;
const MIN_TWEET_CHARS = 91;

// ─── Types ────────────────────────────────────────────────────────────────────

type Media = {
  kind: "photo" | "video";
  fileId: string;
  fileSize?: number;
};

type Session =
  | { stage: "media"; kind: "statement" | "tweet" }
  | { stage: "text"; kind: "statement" | "tweet"; media: Media }
  | {
      stage: "preview";
      kind: "statement" | "tweet";
      media: Media;
      text: string;
      previewMessageId: number;
    }
  | { stage: "admin_add_id" }
  | { stage: "admin_add_country"; telegramId: string }
  | { stage: "admin_remove_id" }
  | { stage: "admin_edit_country_id" }
  | { stage: "admin_edit_country_new"; telegramId: string };

type TelegramUser = { id: number; first_name?: string; username?: string };

type TelegramMessage = {
  message_id: number;
  chat: { id: number };
  from?: TelegramUser;
  text?: string;
  photo?: Array<{ file_id: string; file_size?: number }>;
  video?: { file_id: string; file_size?: number };
};

type TelegramCallbackQuery = {
  id: string;
  from: TelegramUser;
  data?: string;
  message?: TelegramMessage;
};

type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
};

// ─── State ────────────────────────────────────────────────────────────────────

const sessions = new Map<number, Session>();
let botEnabled = true;

// ─── Country flags ────────────────────────────────────────────────────────────

const COUNTRY_FLAGS: Record<string, string> = {
  // خاورمیانه
  "ایران": "🇮🇷", "عراق": "🇮🇶", "سوریه": "🇸🇾", "لبنان": "🇱🇧",
  "فلسطین": "🇵🇸", "اردن": "🇯🇴", "یمن": "🇾🇪", "عربستان": "🇸🇦",
  "عربستان سعودی": "🇸🇦", "کویت": "🇰🇼", "امارات": "🇦🇪",
  "قطر": "🇶🇦", "بحرین": "🇧🇭", "عمان": "🇴🇲", "اسرائیل": "🇮🇱",
  // آسیای مرکزی و قفقاز
  "افغانستان": "🇦🇫", "پاکستان": "🇵🇰", "آذربایجان": "🇦🇿",
  "ارمنستان": "🇦🇲", "گرجستان": "🇬🇪", "قزاقستان": "🇰🇿",
  "ازبکستان": "🇺🇿", "تاجیکستان": "🇹🇯", "ترکمنستان": "🇹🇲",
  // آسیا
  "ترکیه": "🇹🇷", "هند": "🇮🇳", "چین": "🇨🇳", "ژاپن": "🇯🇵",
  "کره جنوبی": "🇰🇷", "کره شمالی": "🇰🇵", "اندونزی": "🇮🇩",
  "مالزی": "🇲🇾", "تایلند": "🇹🇭", "ویتنام": "🇻🇳", "فیلیپین": "🇵🇭",
  // اروپا
  "روسیه": "🇷🇺", "اوکراین": "🇺🇦", "آلمان": "🇩🇪", "فرانسه": "🇫🇷",
  "انگلیس": "🇬🇧", "ایتالیا": "🇮🇹", "اسپانیا": "🇪🇸", "لهستان": "🇵🇱",
  "هلند": "🇳🇱", "بلژیک": "🇧🇪", "سوئد": "🇸🇪", "نروژ": "🇳🇴",
  "دانمارک": "🇩🇰", "فنلاند": "🇫🇮", "سوئیس": "🇨🇭", "اتریش": "🇦🇹",
  "یونان": "🇬🇷", "پرتغال": "🇵🇹", "رومانی": "🇷🇴", "بلغارستان": "🇧🇬",
  "مجارستان": "🇭🇺", "چک": "🇨🇿", "صربستان": "🇷🇸", "کرواسی": "🇭🇷",
  // آمریکا
  "آمریکا": "🇺🇸", "امریکا": "🇺🇸", "کانادا": "🇨🇦", "مکزیک": "🇲🇽",
  "برزیل": "🇧🇷", "آرژانتین": "🇦🇷", "کلمبیا": "🇨🇴", "شیلی": "🇨🇱",
  "پرو": "🇵🇪", "ونزوئلا": "🇻🇪",
  // آفریقا
  "مصر": "🇪🇬", "لیبی": "🇱🇾", "الجزایر": "🇩🇿", "مراکش": "🇲🇦",
  "تونس": "🇹🇳", "سودان": "🇸🇩", "اتیوپی": "🇪🇹", "نیجریه": "🇳🇬",
  "آفریقای جنوبی": "🇿🇦",
  // اقیانوسیه
  "استرالیا": "🇦🇺", "نیوزیلند": "🇳🇿",
};

function countryFlag(country: string): string {
  const key = country.trim().toLowerCase();
  for (const [name, flag] of Object.entries(COUNTRY_FLAGS)) {
    if (name.toLowerCase() === key) return flag + " ";
  }
  return "";
}

// ─── Profanity list ───────────────────────────────────────────────────────────

const PROFANITY_LIST = [
  "کصکش", "کسکش", "کص کش", "کس کش",
  "کیر", "کیری", "کس", "کص",
  "جنده", "جنده باز", "کون", "کونی",
  "مادرجنده", "مادر جنده", "پدرسگ", "پدر سگ",
  "گاییدم", "گاییده", "گایید", "گاییدن", "گاییدی",
  "گاییدیم", "گاییدین", "گاییدش", "گاید", "گاییدنت",
  "ننه جنده", "ننه سگ", "خفه",
  "کیرم", "کیرت", "کیرش", "کیرمون",
  "بکن", "بکنم", "بکنش", "سکس", "سکسی",
  "ساک", "ساک زدن", "ساک زد", "ساک میزنه", "ساک بزن",
  "آشغال", "اوسکل", "اسکل",
  "حرومزاده", "حروم زاده", "مادرقحبه", "مادر قحبه",
  "قحبه", "فاحشه", "لاشی",
  "چس", "چسیدم", "چسیده",
  "شاشیدم", "شاشیده", "شاشید",
  "تخم", "تخمی", "تخمت", "تخمم", "تخمش", "دیوث",
];

function containsProfanity(text: string): boolean {
  const normalized = text.toLowerCase().replace(/\s+/g, " ");
  return PROFANITY_LIST.some((w) => normalized.includes(w.toLowerCase()));
}

// ─── Logging ──────────────────────────────────────────────────────────────────

function log(level: "info" | "error", msg: string, data?: unknown) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${level.toUpperCase()}: ${msg}`;
  if (data) console[level === "error" ? "error" : "log"](line, data);
  else console[level === "error" ? "error" : "log"](line);
}

// ─── HTML & text helpers ──────────────────────────────────────────────────────

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function removeEmojis(value: string) {
  return value
    .replace(
      /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D\u20E3]/gu,
      "",
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isAdmin(user?: TelegramUser) {
  return user?.username?.toLowerCase() === ADMIN_USERNAME;
}

// ─── Keyboards ────────────────────────────────────────────────────────────────

function menuKeyboard() {
  return {
    keyboard: [[{ text: "بیانیه" }, { text: "توییت" }]],
    resize_keyboard: true,
    is_persistent: true,
  };
}

function moderationKeyboard() {
  return {
    inline_keyboard: [[
      { text: "لغو", callback_data: "cancel_publish" },
      { text: "ارسال", callback_data: "send_publish" },
    ]],
  };
}

function adminKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "➕ ثبت بازیکن",    callback_data: "admin_add_player" },
        { text: "🗑 حذف بازیکن",    callback_data: "admin_remove_player" },
      ],
      [
        { text: "👥 مشاهده بازیکنان", callback_data: "admin_view_players" },
        { text: "✏️ ویرایش کشور",    callback_data: "admin_edit_country" },
      ],
      [[
        {
          text: botEnabled
            ? "🟢 ربات روشن است — خاموش کن"
            : "🔴 ربات خاموش است — روشن کن",
          callback_data: "admin_toggle_bot",
        },
      ][0]],
    ],
  };
}

// ─── Telegram API ─────────────────────────────────────────────────────────────

async function telegramRequest<T>(
  method: string,
  body: Record<string, unknown>,
): Promise<T> {
  if (!BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!res.ok || !payload.ok)
    throw new Error(`Telegram ${method} failed: ${payload.description ?? res.statusText}`);
  return payload.result as T;
}

async function sendMessage(
  chatId: number | string,
  text: string,
  extra: Record<string, unknown> = {},
) {
  const html = extra.parse_mode === "HTML";
  return telegramRequest<TelegramMessage>("sendMessage", {
    chat_id: chatId,
    text: html ? text : `<b>${escapeHtml(text)}</b>`,
    parse_mode: "HTML",
    ...extra,
  });
}

async function sendMedia(
  chatId: number | string,
  media: Media,
  extra: Record<string, unknown> = {},
) {
  const method = media.kind === "photo" ? "sendPhoto" : "sendVideo";
  const field  = media.kind === "photo" ? "photo"     : "video";
  return telegramRequest<TelegramMessage>(method, {
    chat_id: chatId, [field]: media.fileId, ...extra,
  });
}

async function answerCallback(id: string, text?: string) {
  await telegramRequest("answerCallbackQuery", {
    callback_query_id: id, ...(text ? { text } : {}),
  });
}

async function editMessage(chatId: number, messageId: number, text: string) {
  await telegramRequest("editMessageText", {
    chat_id: chatId, message_id: messageId,
    text: `<b>${escapeHtml(text)}</b>`,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [] },
  });
}

// ─── DB helpers ───────────────────────────────────────────────────────────────

async function playerFor(telegramId: number) {
  const [p] = await db
    .select().from(botPlayersTable)
    .where(eq(botPlayersTable.telegramId, String(telegramId)))
    .limit(1);
  return p;
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

async function sendWelcome(msg: TelegramMessage) {
  const user   = msg.from;
  const player = user ? await playerFor(user.id) : undefined;
  if (!player) {
    await sendMessage(msg.chat.id,
      "کاربر گرامی، شما مجاز به استفاده از ربات نمی‌باشید ❌",
      { reply_markup: menuKeyboard() });
    return;
  }
  const name    = escapeHtml(user?.first_name ?? "کاربر گرامی");
  const country = escapeHtml(player.country);
  await sendMessage(msg.chat.id,
    `<b>👋 سلام ${name}، خوش آمدید!\n\n🌍 کشور شما: ${country}\n\n⚡️ برای انتشار از دکمه‌های پایین استفاده کنید.\n\n👑 این ربات متعلق به کانال @MilitaryPower_Game است</b>`,
    { parse_mode: "HTML", reply_markup: menuKeyboard() });
}

async function beginPublish(msg: TelegramMessage, kind: "statement" | "tweet") {
  if (!msg.from || !(await playerFor(msg.from.id))) {
    await sendMessage(msg.chat.id, "کاربر گرامی، شما مجاز به استفاده از ربات نمی‌باشید ❌");
    return;
  }
  sessions.set(msg.chat.id, { stage: "media", kind });
  await sendMessage(msg.chat.id,
    kind === "statement"
      ? "🏞 لطفاً رسانه خود را ارسال کنید. (عکس یا ویدیو)\n⚠️ حجم رسانه حداکثر ۲ مگابایت می‌باشد."
      : "🏞 لطفاً عکس مورد نظر خود را ارسال کنید.",
    { reply_markup: menuKeyboard() });
}

function mediaFrom(msg: TelegramMessage, kind: "statement" | "tweet"): Media | undefined {
  const photo = msg.photo?.at(-1);
  if (photo) return { kind: "photo", fileId: photo.file_id, fileSize: photo.file_size };
  if (kind !== "tweet" && msg.video)
    return { kind: "video", fileId: msg.video.file_id, fileSize: msg.video.file_size };
  return undefined;
}

async function handleMedia(msg: TelegramMessage, session: Session) {
  if (session.stage !== "media") return;
  const media = mediaFrom(msg, session.kind);
  if (!media) {
    await sendMessage(msg.chat.id,
      session.kind === "tweet"
        ? "⚠️ کاربر گرامی، لطفاً فقط عکس ارسال کنید."
        : "⚠️ کاربر گرامی، لطفاً یک عکس یا ویدیو ارسال کنید.");
    return;
  }
  if (session.kind === "statement" && (media.fileSize ?? 0) > MAX_STATEMENT_MEDIA_BYTES) {
    await sendMessage(msg.chat.id,
      "❌ کاربر گرامی، حجم رسانه از ۲ مگابایت بیشتر است. لطفاً رسانه سبک‌تری ارسال کنید.");
    return;
  }
  sessions.set(msg.chat.id, { stage: "text", kind: session.kind, media });
  await sendMessage(msg.chat.id,
    session.kind === "statement"
      ? "✅ رسانه دریافت شد.\n\n🗣 لطفاً بیانیه خود را ارسال کنید.\n📏 بیانیه باید حداقل ۴ خط داشته باشد."
      : "✅ عکس دریافت شد.\n\n🗣 لطفاً متن توییت خود را ارسال کنید.\n📏 توییت باید حداقل ۲ خط داشته باشد.");
}

async function handleText(msg: TelegramMessage, session: Session) {
  if (session.stage !== "text" || !msg.text) return;
  const text = removeEmojis(msg.text);
  if (!text) {
    await sendMessage(msg.chat.id,
      "⚠️ کاربر گرامی، متن ارسالی خالی است. لطفاً متن خود را وارد کنید.");
    return;
  }

  if (session.kind === "statement" && text.length < MIN_STATEMENT_CHARS) {
    await sendMessage(msg.chat.id,
      "📏 کاربر گرامی، بیانیه شما باید حداقل ۴ خط داشته باشد.\nلطفاً متن بیشتری بنویسید.");
    return;
  }
  if (session.kind === "tweet" && text.length < MIN_TWEET_CHARS) {
    await sendMessage(msg.chat.id,
      "📏 کاربر گرامی، توییت شما باید حداقل ۲ خط داشته باشد.\nلطفاً متن بیشتری بنویسید.");
    return;
  }
  if (containsProfanity(text)) {
    await sendMessage(msg.chat.id,
      "🚫 کاربر گرامی، متن شما حاوی کلمات نامناسب است و قابل انتشار نمی‌باشد.\nلطفاً متن خود را ویرایش کرده و مجدداً ارسال کنید.");
    return;
  }
  if (session.kind === "statement" && text.length > MAX_STATEMENT_CHARACTERS) {
    await sendMessage(msg.chat.id,
      "❌ کاربر گرامی، متن بیانیه از حد مجاز بیشتر است. لطفاً آن را کوتاه‌تر کنید.");
    return;
  }

  await sendMedia(msg.chat.id, session.media);
  const previewText = session.kind === "statement"
    ? `<b>👁 پیش‌نمایش بیانیه:</b>\n\n<blockquote><b>${escapeHtml(text)}</b></blockquote>`
    : `<b>👁 پیش‌نمایش توییت:</b>\n\n<b>${escapeHtml(text)}</b>`;
  const preview = await sendMessage(msg.chat.id, previewText, {
    parse_mode: "HTML", reply_markup: moderationKeyboard(),
  });
  sessions.set(msg.chat.id, {
    stage: "preview", kind: session.kind,
    media: session.media, text, previewMessageId: preview.message_id,
  });
}

async function publish(session: Extract<Session, { stage: "preview" }>) {
  const text = session.kind === "statement"
    ? `<blockquote><b>${escapeHtml(session.text)}</b></blockquote>`
    : `<b>${escapeHtml(session.text)}</b>`;
  await sendMedia(CHANNEL, session.media, { caption: text, parse_mode: "HTML" });
}

async function handleAdminText(msg: TelegramMessage, session: Session) {
  if (!isAdmin(msg.from) || !msg.text) return;
  const value = msg.text.trim();

  if (session.stage === "admin_remove_id") {
    if (!/^\d+$/.test(value)) {
      await sendMessage(msg.chat.id, "⚠️ آیدی تلگرام باید عددی باشد. لطفاً دوباره وارد کنید.");
      return;
    }
    const deleted = await db
      .delete(botPlayersTable)
      .where(eq(botPlayersTable.telegramId, value))
      .returning({ telegramId: botPlayersTable.telegramId });
    sessions.delete(msg.chat.id);
    await sendMessage(msg.chat.id,
      deleted.length
        ? `✅ بازیکن با آیدی ${value} با موفقیت حذف شد.`
        : `🔍 بازیکنی با آیدی ${value} در سیستم یافت نشد.`,
      { reply_markup: adminKeyboard() });
    return;
  }

  if (session.stage === "admin_add_id") {
    if (!/^\d+$/.test(value)) {
      await sendMessage(msg.chat.id, "⚠️ آیدی تلگرام باید عددی باشد. لطفاً دوباره وارد کنید.");
      return;
    }
    sessions.set(msg.chat.id, { stage: "admin_add_country", telegramId: value });
    await sendMessage(msg.chat.id, "🌍 لطفاً نام کشور این بازیکن را ارسال کنید.");
    return;
  }

  if (session.stage === "admin_add_country") {
    if (!value) {
      await sendMessage(msg.chat.id, "⚠️ نام کشور نمی‌تواند خالی باشد.");
      return;
    }
    await db.insert(botPlayersTable)
      .values({ telegramId: session.telegramId, country: value, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: botPlayersTable.telegramId,
        set: { country: value, updatedAt: new Date() },
      });
    sessions.delete(msg.chat.id);
    await sendMessage(msg.chat.id,
      `✅ بازیکن با آیدی ${session.telegramId} با کشور «${value}» با موفقیت ثبت شد.`,
      { reply_markup: adminKeyboard() });
    return;
  }

  if (session.stage === "admin_edit_country_id") {
    if (!/^\d+$/.test(value)) {
      await sendMessage(msg.chat.id, "⚠️ آیدی تلگرام باید عددی باشد. لطفاً دوباره وارد کنید.");
      return;
    }
    const player = await playerFor(Number(value));
    if (!player) {
      sessions.delete(msg.chat.id);
      await sendMessage(msg.chat.id,
        `🔍 بازیکنی با آیدی ${value} در سیستم یافت نشد.`,
        { reply_markup: adminKeyboard() });
      return;
    }
    sessions.set(msg.chat.id, { stage: "admin_edit_country_new", telegramId: value });
    await sendMessage(msg.chat.id,
      `✏️ کشور فعلی بازیکن ${value}: <b>${escapeHtml(player.country)}</b>\n\nکشور جدید را ارسال کنید:`,
      { parse_mode: "HTML" });
    return;
  }

  if (session.stage === "admin_edit_country_new") {
    if (!value) {
      await sendMessage(msg.chat.id, "⚠️ نام کشور نمی‌تواند خالی باشد.");
      return;
    }
    await db.update(botPlayersTable)
      .set({ country: value, updatedAt: new Date() })
      .where(eq(botPlayersTable.telegramId, session.telegramId));
    sessions.delete(msg.chat.id);
    await sendMessage(msg.chat.id,
      `✅ کشور بازیکن ${session.telegramId} به «${value}» تغییر یافت.`,
      { reply_markup: adminKeyboard() });
  }
}

// ─── Message router ───────────────────────────────────────────────────────────

async function handleMessage(msg: TelegramMessage) {
  const chatId  = msg.chat.id;
  const text    = msg.text?.trim();
  const current = sessions.get(chatId);

  if (!botEnabled && !isAdmin(msg.from)) {
    await sendMessage(chatId, "⚠️ ربات در حال حاضر موقتاً غیرفعال است.");
    return;
  }

  if (text === "/start") {
    sessions.delete(chatId);
    await sendWelcome(msg);
    return;
  }

  if (text === "/admin") {
    if (!isAdmin(msg.from)) {
      await sendMessage(chatId, "⛔ کاربر گرامی، شما اجازه دسترسی به پنل مدیریت را ندارید.");
      return;
    }
    sessions.delete(chatId);
    await sendMessage(chatId, "<b>🛠 پنل مدیریت</b>", {
      parse_mode: "HTML", reply_markup: adminKeyboard(),
    });
    return;
  }

  const adminStages = [
    "admin_add_id", "admin_add_country", "admin_remove_id",
    "admin_edit_country_id", "admin_edit_country_new",
  ] as const;
  if (current && adminStages.includes(current.stage as (typeof adminStages)[number])) {
    await handleAdminText(msg, current);
    return;
  }

  if (text === "بیانیه") { await beginPublish(msg, "statement"); return; }
  if (text === "توییت")  { await beginPublish(msg, "tweet");     return; }

  if (current?.stage === "media") { await handleMedia(msg, current); return; }
  if (current?.stage === "text")  { await handleText(msg, current);  }
}

// ─── Callback router ──────────────────────────────────────────────────────────

async function handleCallback(cb: TelegramCallbackQuery) {
  const chatId = cb.message?.chat.id;
  if (!chatId) { await answerCallback(cb.id); return; }

  // Toggle bot
  if (cb.data === "admin_toggle_bot") {
    if (!isAdmin(cb.from)) { await answerCallback(cb.id, "⛔ شما اجازه دسترسی ندارید."); return; }
    botEnabled = !botEnabled;
    await answerCallback(cb.id, botEnabled ? "✅ ربات روشن شد" : "🔴 ربات خاموش شد");
    await telegramRequest("editMessageReplyMarkup", {
      chat_id: chatId, message_id: cb.message?.message_id,
      reply_markup: adminKeyboard(),
    });
    return;
  }

  // Admin panel actions
  const adminActions = [
    "admin_add_player", "admin_remove_player",
    "admin_view_players", "admin_edit_country",
  ];
  if (adminActions.includes(cb.data ?? "")) {
    if (!isAdmin(cb.from)) { await answerCallback(cb.id, "⛔ شما اجازه دسترسی ندارید."); return; }

    if (cb.data === "admin_add_player") {
      sessions.set(chatId, { stage: "admin_add_id" });
      await answerCallback(cb.id);
      await sendMessage(chatId, "🆔 لطفاً آیدی عددی تلگرام بازیکن جدید را ارسال کنید.");

    } else if (cb.data === "admin_remove_player") {
      sessions.set(chatId, { stage: "admin_remove_id" });
      await answerCallback(cb.id);
      await sendMessage(chatId, "🆔 لطفاً آیدی بازیکنی که باید حذف شود را ارسال کنید.");

    } else if (cb.data === "admin_view_players") {
      await answerCallback(cb.id);
      const players = await db.select().from(botPlayersTable)
        .orderBy(botPlayersTable.telegramId);
      if (!players.length) {
        await sendMessage(chatId, "👥 هیچ بازیکنی ثبت نشده است.", { reply_markup: adminKeyboard() });
      } else {
        const rows = players.map((p, i) =>
          `${i + 1}. 🆔 <code>${escapeHtml(p.telegramId)}</code> — ${countryFlag(p.country)}${escapeHtml(p.country)}`
        ).join("\n");
        await sendMessage(chatId,
          `<b>👥 لیست بازیکنان (${players.length} نفر):</b>\n\n${rows}`,
          { parse_mode: "HTML", reply_markup: adminKeyboard() });
      }

    } else if (cb.data === "admin_edit_country") {
      sessions.set(chatId, { stage: "admin_edit_country_id" });
      await answerCallback(cb.id);
      await sendMessage(chatId, "✏️ آیدی بازیکنی که می‌خواهید کشورش را ویرایش کنید ارسال کنید.");
    }
    return;
  }

  // Publish preview actions
  const session = sessions.get(chatId);
  if (!session || session.stage !== "preview") {
    await answerCallback(cb.id, "⚠️ این پیش‌نمایش دیگر معتبر نیست.");
    return;
  }

  if (cb.data === "cancel_publish") {
    sessions.delete(chatId);
    await answerCallback(cb.id, "❌ لغو شد");
    await editMessage(chatId, session.previewMessageId,
      "❌ ارسال لغو شد. هر زمان آماده شدید می‌توانید مجدداً اقدام کنید.");
    return;
  }

  if (cb.data === "send_publish") {
    try {
      await publish(session);
      sessions.delete(chatId);
      await answerCallback(cb.id, "✅ با موفقیت ارسال شد");
      await editMessage(chatId, session.previewMessageId,
        "✅ محتوای شما با موفقیت در کانال منتشر شد.");
    } catch (err) {
      log("error", "Failed to publish", err);
      await answerCallback(cb.id, "❌ ارسال انجام نشد");
      await sendMessage(chatId,
        "❌ ارسال به کانال انجام نشد. مطمئن شوید ربات در کانال دارای دسترسی ادمین است.");
    }
  }
}

// ─── Entry point ──────────────────────────────────────────────────────────────

export async function startTelegramBot() {
  if (!BOT_TOKEN) {
    log("error", "TELEGRAM_BOT_TOKEN is missing");
    process.exit(1);
  }

  try {
    await telegramRequest("deleteWebhook", { drop_pending_updates: false });
    await telegramRequest("setMyCommands", {
      commands: [
        { command: "start", description: "شروع ربات" },
        { command: "admin", description: "پنل مدیریت" },
      ],
    });
  } catch (err) {
    log("error", "Bot setup failed", err);
    process.exit(1);
  }

  let offset = 0;
  log("info", "Telegram bot polling started ✅");

  while (true) {
    try {
      const updates = await telegramRequest<TelegramUpdate[]>("getUpdates", {
        offset, timeout: 25, allowed_updates: ["message", "callback_query"],
      });
      for (const update of updates ?? []) {
        offset = update.update_id + 1;
        if (update.callback_query) await handleCallback(update.callback_query);
        else if (update.message)   await handleMessage(update.message);
      }
    } catch (err) {
      log("error", "Polling error", err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}
