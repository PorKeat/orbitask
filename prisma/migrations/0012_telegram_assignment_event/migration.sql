-- Include task assignment alerts in the default Telegram event set.
ALTER TABLE "TelegramConnection"
ALTER COLUMN "events" SET DEFAULT ARRAY[
  'card.created',
  'card.assigned',
  'card.moved',
  'card.completed',
  'comment.created'
]::TEXT[];

-- Enable assignment alerts for existing destinations that already receive alerts.
UPDATE "TelegramConnection"
SET "events" = array_append("events", 'card.assigned')
WHERE cardinality("events") > 0
  AND NOT ('card.assigned' = ANY("events"));
