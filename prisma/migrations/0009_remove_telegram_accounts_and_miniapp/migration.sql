-- Remove Telegram account linking, Mini App templates, and token-to-Telegram-user binding.
DROP TABLE "TelegramTemplate";
DROP TABLE "TelegramUserLink";
DROP INDEX IF EXISTS "TelegramToken_telegramUserId_purpose_usedAt_idx";
ALTER TABLE "TelegramToken" DROP COLUMN IF EXISTS "telegramUserId";
CREATE INDEX "TelegramToken_purpose_usedAt_expiresAt_idx" ON "TelegramToken"("purpose", "usedAt", "expiresAt");
