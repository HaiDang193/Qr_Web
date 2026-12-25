CREATE TABLE `audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_user_id` text,
	`action` text NOT NULL,
	`target_user_id` text,
	`metadata` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`target_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_logs_target_user_idx` ON `audit_logs` (`target_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `customer_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`full_name` text NOT NULL,
	`full_name_search` text NOT NULL,
	`date_of_birth` text NOT NULL,
	`gender` text NOT NULL,
	`address` text,
	`family_phone` text NOT NULL,
	`public_condition_id` text,
	`blood_group` text DEFAULT 'UNKNOWN' NOT NULL,
	`weight_kg` real,
	`height_cm` real,
	`avatar_key` text,
	`public_consent_at` integer,
	`public_paused_at` integer,
	`public_paused_until` integer,
	`public_hidden_fields` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "customer_profiles_full_name_length" CHECK(length(trim("customer_profiles"."full_name")) BETWEEN 1 AND 100),
	CONSTRAINT "customer_profiles_dob_min" CHECK("customer_profiles"."date_of_birth" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND "customer_profiles"."date_of_birth" >= '1900-01-01'),
	CONSTRAINT "customer_profiles_address_length" CHECK(length("customer_profiles"."address") <= 255),
	CONSTRAINT "customer_profiles_family_phone_e164" CHECK("customer_profiles"."family_phone" GLOB '+[1-9]*' AND substr("customer_profiles"."family_phone", 2) NOT GLOB '*[^0-9]*' AND length("customer_profiles"."family_phone") BETWEEN 9 AND 16),
	CONSTRAINT "customer_profiles_weight_range" CHECK("customer_profiles"."weight_kg" BETWEEN 1 AND 400),
	CONSTRAINT "customer_profiles_height_range" CHECK("customer_profiles"."height_cm" BETWEEN 30 AND 260),
	CONSTRAINT "customer_profiles_pause_consistency" CHECK("customer_profiles"."public_paused_until" IS NULL OR "customer_profiles"."public_paused_at" IS NOT NULL),
	CONSTRAINT "customer_profiles_hidden_fields_json" CHECK(json_type("customer_profiles"."public_hidden_fields") = 'array'),
	CONSTRAINT "customer_profiles_gender_known" CHECK("customer_profiles"."gender" IN ('MALE', 'FEMALE', 'OTHER')),
	CONSTRAINT "customer_profiles_blood_group_known" CHECK("customer_profiles"."blood_group" IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN'))
);
--> statement-breakpoint
CREATE TABLE `medical_content` (
	`key` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `otp_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`channel` text NOT NULL,
	`purpose` text NOT NULL,
	`otp_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempt_count` integer DEFAULT 0 NOT NULL,
	`verified_at` integer,
	`reset_token_hash` text,
	`reset_token_expires_at` integer,
	`consumed_at` integer,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "otp_verifications_channel_known" CHECK("otp_verifications"."channel" IN ('EMAIL', 'SMS')),
	CONSTRAINT "otp_verifications_attempt_count_non_negative" CHECK("otp_verifications"."attempt_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX `otp_verifications_user_purpose_idx` ON `otp_verifications` (`user_id`,`purpose`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `otp_verifications_reset_token_hash_key` ON `otp_verifications` (`reset_token_hash`);--> statement-breakpoint
CREATE TABLE `qr_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token` text NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`created_by_id` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`revoked_by_id` text,
	`revoked_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`revoked_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "qr_codes_status_known" CHECK("qr_codes"."status" IN ('ACTIVE', 'REVOKED')),
	CONSTRAINT "qr_codes_revoked_consistency" CHECK(("qr_codes"."status" = 'REVOKED') = ("qr_codes"."revoked_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qr_codes_token_key` ON `qr_codes` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `qr_codes_one_active_per_user` ON `qr_codes` (`user_id`) WHERE "qr_codes"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX `qr_codes_user_id_idx` ON `qr_codes` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `qr_scan_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`qr_code_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`qr_code_id`) REFERENCES `qr_codes`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "qr_scan_events_kind_known" CHECK("qr_scan_events"."kind" IN ('VIEW', 'CALL_FAMILY'))
);
--> statement-breakpoint
CREATE INDEX `qr_scan_events_user_created_idx` ON `qr_scan_events` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `qr_scan_events_created_at_idx` ON `qr_scan_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `refresh_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`family_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`replaced_by_id` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`replaced_by_id`) REFERENCES `refresh_tokens`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `refresh_tokens_token_hash_key` ON `refresh_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_user_id_idx` ON `refresh_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_family_id_idx` ON `refresh_tokens` (`family_id`);--> statement-breakpoint
CREATE TABLE `stored_objects` (
	`key` text PRIMARY KEY NOT NULL,
	`content_type` text NOT NULL,
	`data` blob NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`email` text,
	`phone` text,
	`password_hash` text NOT NULL,
	`must_change_password` integer DEFAULT true NOT NULL,
	`failed_login_count` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`password_changed_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`last_login_at` integer,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	CONSTRAINT "users_email_or_phone_required" CHECK("users"."email" IS NOT NULL OR "users"."phone" IS NOT NULL),
	CONSTRAINT "users_email_lowercase" CHECK("users"."email" = lower("users"."email")),
	CONSTRAINT "users_phone_e164" CHECK("users"."phone" GLOB '+[1-9]*' AND substr("users"."phone", 2) NOT GLOB '*[^0-9]*' AND length("users"."phone") BETWEEN 9 AND 16),
	CONSTRAINT "users_role_known" CHECK("users"."role" IN ('ADMIN', 'CUSTOMER')),
	CONSTRAINT "users_status_known" CHECK("users"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "users_failed_login_count_non_negative" CHECK("users"."failed_login_count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_key` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_phone_key` ON `users` (`phone`);--> statement-breakpoint
CREATE INDEX `users_role_status_idx` ON `users` (`role`,`status`);