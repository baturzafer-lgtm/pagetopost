CREATE TABLE `oauth_states` (
	`state` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`user_id` text NOT NULL,
	`platform` text NOT NULL,
	`code_verifier` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `social_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`platform` text NOT NULL,
	`mode` text NOT NULL,
	`handle` text NOT NULL,
	`external_id` text NOT NULL,
	`encrypted_tokens` text NOT NULL,
	`status` text DEFAULT 'connected' NOT NULL,
	`token_expires_at` text,
	`connected_at` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_ws_platform_idx` ON `social_accounts` (`workspace_id`,`platform`);