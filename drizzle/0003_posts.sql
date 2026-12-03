CREATE TABLE `post_events` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`at` text NOT NULL,
	`kind` text NOT NULL,
	`message` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `post_events_post_idx` ON `post_events` (`post_id`,`at`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`suggestion_id` text,
	`platform` text NOT NULL,
	`caption` text NOT NULL,
	`media_asset_id` text,
	`status` text NOT NULL,
	`scheduled_at` text,
	`posted_at` text,
	`external_id` text,
	`external_url` text,
	`sandbox` integer DEFAULT false NOT NULL,
	`error_message` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`retry_at` text,
	`created_by` text NOT NULL,
	`approved_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`suggestion_id`) REFERENCES `content_suggestions`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`media_asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `posts_ws_idx` ON `posts` (`workspace_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `posts_due_idx` ON `posts` (`status`,`scheduled_at`);