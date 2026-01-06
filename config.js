// config.js

// .env ni faqat shu faylda yuklaymiz
require('dotenv').config();

// Channel ID va ADMIN_ID int bo'lishi kerak
const CHANNEL_ID = parseInt(process.env.CHANNEL_ID, 10);
const ADMIN_ID = parseInt(process.env.ADMIN_ID, 10);
const BOT_TOKEN = process.env.BOT_TOKEN;

if (!BOT_TOKEN || Number.isNaN(ADMIN_ID) || Number.isNaN(CHANNEL_ID)) {
  throw new Error("❌ .env noto‘g‘ri to‘ldirilgan (BOT_TOKEN, ADMIN_ID yoki CHANNEL_ID xato)");
}

module.exports = {
  BOT_TOKEN,
  ADMIN_ID,
  CHANNEL_ID,
  // Agar keyinchalik DB nomi kerak bo'lsa, shu yerda boshqariladi
  USERS_DB_NAME: 'users.json',
};