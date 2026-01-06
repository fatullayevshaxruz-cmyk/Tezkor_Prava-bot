/*********
 * TEZKOR PRAVA – FINAL STABLE
 *********/

const { Telegraf, Markup } = require('telegraf');
const fs = require('fs').promises;
const path = require('path');
const express = require('express');
const { BOT_TOKEN, ADMIN_ID, CHANNEL_ID } = require('./config');

/* ========== BOT ========== */
const bot = new Telegraf(BOT_TOKEN);

const app = express();
app.get('/', (_, res) => {
  res.send('Tezkor-Prava bot ishga tushdi');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

/* ========== DB ========== */
const DB_FILE = path.join(__dirname, 'users.json');
let DB = {};

async function loadDB() {
  try {
    DB = JSON.parse(await fs.readFile(DB_FILE, 'utf8'));
  } catch {
    DB = {};
  }
}
async function saveDB() {
  await fs.writeFile(DB_FILE, JSON.stringify(DB, null, 2));
}

/* ========== HELPERS ========== */
const isUzbekPhone = (p) => /^\+998\d{9}$/.test(p);

/* ========== STATES ========== */
const STATE = {
  NAME: 'NAME',
  PHONE: 'PHONE',
  CATEGORY: 'CATEGORY',
  TIME: 'TIME',
  DOCS: 'DOCS',
  DONE: 'DONE'
};

/* ========== KEYBOARDS ========== */
const categoryKB = Markup.inlineKeyboard([
  [Markup.button.callback("A", "CAT_A"), Markup.button.callback("B", "CAT_B"), Markup.button.callback("BC", "CAT_BC")],
  [Markup.button.callback("C", "CAT_C"), Markup.button.callback("D", "CAT_D"), Markup.button.callback("E", "CAT_E")]
]);

const timeKB = Markup.inlineKeyboard([
  [Markup.button.callback("Ertalab 10:00–12:00", "TIME_MORNING")],
  [Markup.button.callback("Namozshom 16:00–18:00", "TIME_DAY")],
  [Markup.button.callback("Kechgi 19:00–21:00", "TIME_EVENING")]
]);

const finishInline = Markup.inlineKeyboard([
  [Markup.button.callback("📤 Hujjatlarni yakunlash", "FINISH_DOCS")]
]);

const adminButtons = (uid) => Markup.inlineKeyboard([
  [Markup.button.callback("✅ Hujjatlar tayyor", `OK_${uid}`)],
  [Markup.button.callback("❌ Kamchilik bor", `BAD_${uid}`)]
]);

/* ========== START ========== */
bot.start(async (ctx) => {
  await loadDB();
  DB[ctx.from.id] = { state: STATE.NAME, photos: [] };
  await saveDB();

  await ctx.reply("🚗 Tezkor-Prava botiga xush kelibsiz!\n\nIsm familiyangizni kiriting:");
});

/* ========== TEXT ========== */
bot.on('text', async (ctx) => {
  await loadDB();
  const u = DB[ctx.from.id];
  if (!u) return;

  if (u.state === STATE.NAME) {
    u.name = ctx.message.text.trim();
    u.state = STATE.PHONE;
    await saveDB();
    return ctx.reply("📞 Telefon raqamingizni kiriting (+998xxxxxxxxx)");
  }

  if (u.state === STATE.PHONE) {
    if (!isUzbekPhone(ctx.message.text.trim())) {
      return ctx.reply("❌ Telefon raqam +998 bilan boshlanishi kerak");
    }
    u.phone = ctx.message.text.trim();
    u.state = STATE.CATEGORY;
    await saveDB();
    return ctx.reply("🚗 Qaysi kategoriyada o‘qigansiz?", categoryKB);
  }
});

/* ========== CALLBACKS ========== */
bot.on('callback_query', async (ctx) => {
  await loadDB();
  const u = DB[ctx.from.id];
  const data = ctx.callbackQuery.data;

  // Admin harakatlarini alohida tekshiramiz
  const isAdminAction =
    ctx.from.id === ADMIN_ID &&
    (data.startsWith("OK_") || data.startsWith("BAD_"));

  // Foydalanuvchi callbacklari uchun spinnerni yopib qo'yamiz
  if (!isAdminAction) {
    await ctx.answerCbQuery();
  }

  // Agar foydalanuvchi bazada topilmasa va bu admin harakati bo'lmasa
  // eski sessiya bo'lishi mumkin – foydalanuvchidan qayta /start bosishni so'raymiz
  if (!u && !isAdminAction) {
    await ctx.reply("⚠️ Sessiya topilmadi.\nIltimos, qayta boshlash uchun /start buyrug‘ini bosing.");
    return;
  }

  /* CATEGORY */
  if (data.startsWith("CAT_") && u) {
    u.category = data.replace("CAT_", "");
    u.state = STATE.TIME;
    await saveDB();
    await ctx.editMessageText("⏰ Dars vaqtini tanlang:", timeKB);
    return;
  }

  /* TIME */
  if (data.startsWith("TIME_") && u) {
    u.time =
      data === "TIME_MORNING" ? "10:00–12:00" :
      data === "TIME_DAY" ? "16:00–18:00" :
      "19:00–21:00";

    u.state = STATE.DOCS;
    await saveDB();

    await ctx.editMessageText(
      "🎉 Siz ro‘yxatdan o‘tdingiz!\n\n📸 Hujjatlarni rasm qilib yuboring.\nTugatgach pastdagi tugmani bosing 👇",
      finishInline
    );
    return;
  }

/* FINISH DOCS */
if (data === "FINISH_DOCS" && u) {

  // Hali birorta ham rasm saqlanmagan bo'lsa
  if (!u.photos || !Array.isArray(u.photos) || u.photos.length === 0) {
    return ctx.reply("❌ Avval kamida bitta rasm yuboring");
  }

  // 🟢 BARCHA RASMLARNI 10 TADAN BO'LIB — ALBOM KO‘RINISHIDA YUBORAMIZ
  const MAX_MEDIA_PER_GROUP = 10;
  const photos = u.photos;

  for (let i = 0; i < photos.length; i += MAX_MEDIA_PER_GROUP) {
    const chunk = photos.slice(i, i + MAX_MEDIA_PER_GROUP);

    const mediaGroup = chunk.map((fileId, index) => ({
      type: 'photo',
      media: fileId,
      // Faqat birinchi albomning birinchi rasmini caption bilan yuboramiz
      ...(i === 0 && index === 0
        ? {
            caption:
`🆕 Yangi hujjatlar

👤 ${u.name}
📞 ${u.phone}
🚗 ${u.category}
⏰ ${u.time}`
          }
        : {})
    }));

    await ctx.telegram.sendMediaGroup(
      CHANNEL_ID,
      mediaGroup
    );
  }

  // 🔘 4. ADMIN TUGMALARI — ALOHIDA XABAR
  await ctx.telegram.sendMessage(
    CHANNEL_ID,
    "👇 Hujjatlarni tekshirib qarorni tanlang:",
    adminButtons(ctx.from.id)
  );

  // 🟢 5. ENDI HOLATNI YAKUNLAYMIZ
  u.state = STATE.DONE;
  // Rasm ro'yxatini tozalab qo'yamiz, shunda qayta yuborilmaydi
  u.photos = [];
  await saveDB();

  // 🟢 6. USERGA JAVOB
  await ctx.editMessageText(
    "⏳ Hujjatlaringiz admin tekshiruviga yuborildi.\n\n"
    + "Admin tekshirib sizga javob beradi."
  );

  return;
}




  /* ADMIN */
  if (isAdminAction) {
    const uid = data.split("_")[1];
    const user = DB[uid];
    if (!user) return;

    const msg = data.startsWith("OK_")
      ? `✅ Ro‘yxatdan 100% o‘tdingiz!\n\nSizni ${user.time} darsda kutib qolamiz.`
      : '❌ Hujjatlaringizda kamchilik bor.\nO‘qish payti olib keling.';

    user.state = STATE.DONE;
    await saveDB();

    await ctx.telegram.sendMessage(uid, msg);
    await ctx.editMessageReplyMarkup();
    await ctx.answerCbQuery("Yuborildi");
  }
});

/* ========== PHOTO ========== */
bot.on('photo', async (ctx) => {
  const u = DB[ctx.from.id];
  if (!u || u.state !== STATE.DOCS) return;

  // Eski yozuvlarda photos bo'lmasligi mumkin, xavfsiz qilib olamiz
  if (!Array.isArray(u.photos)) {
    u.photos = [];
  }

  const beforeCount = u.photos.length;

  // Eng sifatli variantini olamiz (oxirgi element)
  const photos = ctx.message.photo || [];
  const fileId = photos[photos.length - 1].file_id;
  u.photos.push(fileId);
  await saveDB();

  // Debug uchun loglar
  console.log('PHOTO FROM:', ctx.from.id, 'OLD COUNT:', beforeCount, 'NEW COUNT:', u.photos.length);

  // Birinchi rasmda tugma + son, keyingi rasmlarda faqat son
  if (beforeCount === 0) {
    await ctx.reply(
      `📸 Rasm qabul qilindi (jami: ${u.photos.length})`,
      finishInline
    );
  } else {
    await ctx.reply(
      `📸 Rasm qabul qilindi (jami: ${u.photos.length})`
    );
  }
});

/* ========== LAUNCH ========== */
bot.launch();
console.log("✅ Tezkor-Prava bot ishga tushdi");

process.once('SIGINT', () => bot.stop());
process.once('SIGTERM', () => bot.stop());