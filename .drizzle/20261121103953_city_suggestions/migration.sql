CREATE TABLE `city_suggestion_counts` (
	`status` text PRIMARY KEY,
	`count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `city_suggestions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`suggested_by` integer NOT NULL,
	`city_id` integer NOT NULL,
	`name` text NOT NULL,
	`region` text,
	`country_code` text NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`population` integer NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`city_search_id` integer,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_city_suggestions_suggested_by_users_id_fk` FOREIGN KEY (`suggested_by`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_city_suggestions_city_search_id_city_searches_id_fk` FOREIGN KEY (`city_search_id`) REFERENCES `city_searches`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `city_suggestions_waiting_city_id_unique` ON `city_suggestions` (`city_id`) WHERE "city_suggestions"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX `city_suggestions_status_id_idx` ON `city_suggestions` (`status`,`id`);--> statement-breakpoint
CREATE INDEX `city_suggestions_suggested_by_id_idx` ON `city_suggestions` (`suggested_by`,`id`);--> statement-breakpoint
CREATE INDEX `city_suggestions_city_search_id_idx` ON `city_suggestions` (`city_search_id`);--> statement-breakpoint
INSERT INTO `city_suggestion_counts` (`status`, `count`) VALUES ('waiting', 0), ('accepted', 0);
--> statement-breakpoint
CREATE TRIGGER `city_suggestions_counted_on_insert` AFTER INSERT ON `city_suggestions` BEGIN
	UPDATE `city_suggestion_counts` SET `count` = `count` + 1 WHERE `status` = NEW.`status`;
END;
--> statement-breakpoint
CREATE TRIGGER `city_suggestions_counted_on_update` AFTER UPDATE OF `status` ON `city_suggestions`
WHEN OLD.`status` IS NOT NEW.`status` BEGIN
	UPDATE `city_suggestion_counts` SET `count` = `count` - 1 WHERE `status` = OLD.`status`;
	UPDATE `city_suggestion_counts` SET `count` = `count` + 1 WHERE `status` = NEW.`status`;
END;
--> statement-breakpoint
CREATE TRIGGER `city_suggestions_counted_on_delete` AFTER DELETE ON `city_suggestions` BEGIN
	UPDATE `city_suggestion_counts` SET `count` = `count` - 1 WHERE `status` = OLD.`status`;
END;
