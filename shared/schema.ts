import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  integer,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique().notNull(),
  // Permanent random 10-digit ID for creator-to-user messaging; assigned by the
  // server, never edited by the user. Deliberately NOT marked .unique() here:
  // drizzle-kit then offers to TRUNCATE the users table when the column is added.
  // Uniqueness is enforced by an index the server creates at startup
  // (see server/utils/userCode.ts).
  userCode: varchar("user_code", { length: 10 }),
  // App language code from shared/languages.ts ("en", "es", "ar"…). Null = English.
  // Added at startup by server/utils/userLanguage.ts if missing.
  language: varchar("language", { length: 8 }),
  // The user's last known time zone (IANA name like "America/Edmonton", or a
  // UTC offset in minutes as text). Lets background jobs (reminders that fire
  // while the app is closed) know the user's local time of day.
  // Added at startup by server/utils/userTime.ts if missing.
  timeZone: varchar("time_zone", { length: 64 }),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  nickname: varchar("nickname"), // Optional preferred name; used for in-app greetings/notifications instead of firstName when set
  profileImageUrl: varchar("profile_image_url"),
  defaultRudenessLevel: integer("default_rudeness_level").default(3),
  defaultVoiceCharacter: varchar("default_voice_character").default("default"),
  voiceNotifications: boolean("voice_notifications").default(true),
  emailNotifications: boolean("email_notifications").default(false),
  browserNotifications: boolean("browser_notifications").default(true),
  // Enhanced user preferences
  gender: varchar("gender"), // "male", "female", "other"
  genderSpecificReminders: boolean("gender_specific_reminders").default(false),
  ethnicity: varchar("ethnicity"), // Country/cultural background
  ethnicitySpecificQuotes: boolean("ethnicity_specific_quotes").default(false),
  age: integer("age"), // User's age
  country: varchar("country"), // Country where user lives

  // Subscription fields
  subscriptionStatus: varchar("subscription_status").default("free"), // free, active, canceled, past_due
  revenueCatCustomerId: varchar("revenuecat_customer_id"),
  revenueCatEntitlements: jsonb("revenuecat_entitlements"), // Store active entitlements from RevenueCat
  subscriptionPlan: varchar("subscription_plan").default("free"), // free, premium
  subscriptionEndsAt: timestamp("subscription_ends_at"),
  monthlyReminderUsage: jsonb("monthly_reminder_usage"), // Track reminders per month for free users

  // UI Preferences
  simplifiedInterface: boolean("simplified_interface").default(false),
  niceMode: boolean("nice_mode").default(false).notNull(),
  backdropTheme: varchar("backdrop_theme").default("light"), // "light" | "dark" | "auto" — "dark" is the Zero Dark Thirty backdrop
  alarmSound: text("alarm_sound").default("gentle-chime"),
  passwordHash: text("password_hash"),
  emailVerified: boolean("email_verified").default(true), // true for all existing/OAuth users; false for new email-signup until verified
  emailVerificationToken: text("email_verification_token"),
  resetToken: text("reset_token"),
  resetTokenExpiry: timestamp("reset_token_expiry"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const reminders = pgTable("reminders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text("title").notNull(),
  rudeMessage: text("rude_message").notNull(),
  originalMessage: text("original_message").notNull(),
  context: text("context"), // Optional user-provided context about what the reminder is for
  rudenessLevel: integer("rudeness_level").notNull(),
  scheduledFor: timestamp("scheduled_for").notNull(),
  completed: boolean("completed").default(false),
  completedAt: timestamp("completed_at"),
  notAccomplished: boolean("not_accomplished").default(false),
  notAccomplishedAt: timestamp("not_accomplished_at"),
  loggedAt: timestamp("logged_at"),
  // "It Hit" feedback — did this rude message land? Optional short comment,
  // screened the same way as any other free-text user input (see moderationService
  // and the profanity/junk filter in routes.ts).
  hitConfirmed: boolean("hit_confirmed").default(false),
  hitComment: text("hit_comment"),
  hitAt: timestamp("hit_at"),
  browserNotification: boolean("browser_notification").default(true),
  voiceNotification: boolean("voice_notification").default(false),
  emailNotification: boolean("email_notification").default(false),
  voiceCharacter: varchar("voice_character").default("default"),
  attachments: text("attachments").array().default(sql`'{}'::text[]`),
  motivationalQuote: text("motivational_quote"),
  // AI-generated response variants
  responses: text("responses").array().default(sql`'{}'::text[]`), // Store all AI-generated response options
  // Multi-day selection functionality
  isMultiDay: boolean("is_multi_day").default(false),
  selectedDays: text("selected_days").array().default(sql`'{}'::text[]`), // ["monday", "wednesday", "friday"]
  daySpecificMessages: text("day_specific_messages"), // JSON string with day-specific rude messages
  // True for a personal reminder the creator wrote for this user (the "wind
  // tunnel"). Its wording is never rewritten by the AI. Set only by the server;
  // users cannot send it. Added at startup by server/utils/windTunnel.ts.
  fromCreator: boolean("from_creator").default(false),
  // Who the wind-tunnel reminder says it is from ("Mo · Founder"…). Empty: "the Bold Box team".
  creatorLabel: text("creator_label"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Log of everything the creator sent through the wind tunnel (email or personal reminder).
// Created at startup by server/utils/windTunnel.ts.
export const creatorMessages = pgTable("creator_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  kind: varchar("kind", { length: 16 }).notNull(), // "email" | "reminder"
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  userCode: varchar("user_code", { length: 10 }),
  toEmail: varchar("to_email"),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  deliverAt: timestamp("deliver_at").notNull(),
  timeMode: varchar("time_mode", { length: 16 }).notNull(), // "now" | "user_local" | "my_time"
  timeZoneUsed: varchar("time_zone_used", { length: 64 }),
  status: varchar("status", { length: 16 }).notNull().default("scheduled"), // scheduled | sent | failed | cancelled
  reminderId: varchar("reminder_id"),
  error: text("error"),
  createdBy: varchar("created_by"),
  createdAt: timestamp("created_at").defaultNow(),
  sentAt: timestamp("sent_at"),
  voiceUrl: text("voice_url"), // a voice note (owner only): attached to the email / reminder
  senderLabel: text("sender_label"), // the name/title shown to the user as the sender
  readAloud: boolean("read_aloud").default(true), // Reem reads the reminder out loud when it pops up
});
export type CreatorMessage = typeof creatorMessages.$inferSelect;

export const rudePhrasesData = pgTable("rude_phrases_data", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  rudenessLevel: integer("rudeness_level").notNull(),
  phrase: text("phrase").notNull(),
  category: varchar("category").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const premiumWhitelist = pgTable("premium_whitelist", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique().notNull(),
  addedBy: varchar("added_by").notNull(), // Admin user ID who added this email
  createdAt: timestamp("created_at").defaultNow(),
});

// Reminder event log — persists completion/missed history even after reminders are deleted
export const reminderEvents = pgTable("reminder_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  reminderId: varchar("reminder_id"), // nullable: reminder may have been deleted
  action: varchar("action").notNull(), // 'completed' | 'missed'
  scheduledFor: timestamp("scheduled_for").notNull(), // original reminder time
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("IDX_reminder_events_user").on(table.userId),
  index("IDX_reminder_events_reminder").on(table.reminderId),
  // NOTE: A unique index on (reminderId, action) exists in the database but is
  // managed at app startup via raw SQL in server/index.ts (dedupAndIndexReminderEvents),
  // not by drizzle. This avoids deploy-time migration failures on production
  // databases that still contain pre-fix duplicate rows.
]);

// Feature flags — admin-controlled on/off switches for app features
export const featureFlags = pgTable("feature_flags", {
  key: varchar("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  description: text("description"),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedBy: varchar("updated_by"),
});

// Auth tokens for mobile authentication (cross-origin cookie workaround)
export const authTokens = pgTable("auth_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  token: varchar("token").unique().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  // Optional tag distinguishing what a token is for. Regular mobile-app login
  // tokens leave this null; the long-lived token issued for the Siri/Shortcuts
  // App Intent (see /api/auth/siri-token) is tagged 'siri' so it can be looked
  // up and rotated independently of the user's normal session token.
  label: varchar("label"),
}, (table) => [index("IDX_auth_tokens_token").on(table.token), index("IDX_auth_tokens_user").on(table.userId)]);

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

const baseInsertReminderSchema = createInsertSchema(reminders).omit({
  id: true,
  userId: true,
  rudeMessage: true,
  createdAt: true,
  updatedAt: true,
  completedAt: true,
  loggedAt: true,
  fromCreator: true,
  creatorLabel: true,
});

export const insertReminderSchema = baseInsertReminderSchema.refine((data) => {
  const scheduledDate = new Date(data.scheduledFor);
  const now = new Date();
  const oneWeekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return scheduledDate >= now && scheduledDate <= oneWeekFromNow;
}, {
  message: "Reminder can only be scheduled up to one week in advance",
  path: ["scheduledFor"],
});

export const insertRudePhraseSchema = createInsertSchema(rudePhrasesData).omit({
  id: true,
  createdAt: true,
});

export const insertPremiumWhitelistSchema = createInsertSchema(premiumWhitelist).omit({
  id: true,
  createdAt: true,
});

// Authentication schemas
export const registerSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required").optional(),
  lastName: z.string().min(1, "Last name is required").optional(),
});

export const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

// Update schemas
export const updateReminderSchema = baseInsertReminderSchema.partial();
export const updateUserSchema = insertUserSchema.partial();

// Types
export type User = typeof users.$inferSelect;
export type UpsertUser = Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>> & { id: string };
export type InsertReminder = z.infer<typeof insertReminderSchema>;
export type UpdateReminder = z.infer<typeof updateReminderSchema>;
export type Reminder = typeof reminders.$inferSelect;
export type RudePhrase = typeof rudePhrasesData.$inferSelect;
export type InsertRudePhrase = z.infer<typeof insertRudePhraseSchema>;
export type PremiumWhitelist = typeof premiumWhitelist.$inferSelect;
export type InsertPremiumWhitelist = z.infer<typeof insertPremiumWhitelistSchema>;
export type FeatureFlag = typeof featureFlags.$inferSelect;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const insertReminderEventSchema = createInsertSchema(reminderEvents).omit({
  id: true,
  createdAt: true,
});
export type InsertReminderEvent = z.infer<typeof insertReminderEventSchema>;
export type ReminderEvent = typeof reminderEvents.$inferSelect;