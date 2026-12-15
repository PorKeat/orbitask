-- Advanced Telegram alert controls (filters, formatting, quiet hours).
ALTER TABLE "TelegramConnection" ADD COLUMN "alertConfig" JSONB;
