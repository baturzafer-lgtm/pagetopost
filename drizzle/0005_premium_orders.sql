CREATE TABLE `premium_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`job_id` text NOT NULL,
	`service_id` text NOT NULL,
	`service_label` text NOT NULL,
	`scope_text` text NOT NULL,
	`model` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_cents` integer NOT NULL,
	`total_cents` integer NOT NULL,
	`confirmed_by` text NOT NULL,
	`confirmed_at` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `generation_jobs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `premium_job_idx` ON `premium_orders` (`job_id`);--> statement-breakpoint
CREATE INDEX `premium_ws_idx` ON `premium_orders` (`workspace_id`,`confirmed_at`);