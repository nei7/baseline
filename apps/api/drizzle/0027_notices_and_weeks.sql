ALTER TABLE "assistant_settings" ADD COLUMN "weekly_on" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "weekly_time" text DEFAULT '08:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "weekly_lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "weekly_done_for" date;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "weekly_tries" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "weekly_problem" text;--> statement-breakpoint
ALTER TABLE "assistant_summaries" ADD COLUMN "detail" jsonb;--> statement-breakpoint
ALTER TABLE "reminder_settings" ADD COLUMN "habits" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_settings" ADD COLUMN "names" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reminders_sent" ADD COLUMN "again_at" timestamp with time zone;