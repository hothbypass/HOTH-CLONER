CREATE TABLE `clone_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`requestId` int NOT NULL,
	`type` enum('info','success','error','warning') NOT NULL,
	`message` text NOT NULL,
	`step` varchar(128),
	`timestamp` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `clone_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cloning_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`sourceGuildId` varchar(64) NOT NULL,
	`targetGuildId` varchar(64) NOT NULL,
	`sourceToken` text NOT NULL,
	`targetToken` text NOT NULL,
	`status` enum('pending','processing','completed','failed') NOT NULL DEFAULT 'pending',
	`options` json,
	`progress` int DEFAULT 0,
	`errorMessage` text,
	`requestedBy` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	CONSTRAINT `cloning_requests_id` PRIMARY KEY(`id`)
);
