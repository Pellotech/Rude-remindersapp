import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  // Railway's pre-deploy step runs "drizzle-kit push --force". Without this list it treated every
  // table that isn't in shared/schema.ts as unwanted and dropped it on each deploy — so tables the
  // server creates itself at start-up (app_settings + mode_pictures, staff, audit_log, ai_usage,
  // upload_log, dev_space_*, message_lines, revenue_events) came back empty after every push.
  // Only the tables below are managed by drizzle; everything else is left alone.
  tablesFilter: [
    "users", "reminders", "reminder_events", "auth_tokens", "creator_messages",
    "feature_flags", "premium_whitelist", "rude_phrases_data", "sessions",
  ],
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
