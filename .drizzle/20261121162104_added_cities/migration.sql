CREATE TABLE `added_cities` (
	`city_id` integer PRIMARY KEY,
	`name` text NOT NULL,
	`region` text,
	`country_code` text NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`population` integer NOT NULL,
	`city_search_id` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_added_cities_city_search_id_city_searches_id_fk` FOREIGN KEY (`city_search_id`) REFERENCES `city_searches`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `city_counts` (
	`kind` text PRIMARY KEY,
	`count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `added_cities_population_city_id_idx` ON `added_cities` (`population`,`city_id`);--> statement-breakpoint
CREATE INDEX `added_cities_city_search_id_idx` ON `added_cities` (`city_search_id`);--> statement-breakpoint
DROP TABLE `city_suggestion_counts`;--> statement-breakpoint
DROP TRIGGER `city_suggestions_counted_on_insert`;
--> statement-breakpoint
DROP TRIGGER `city_suggestions_counted_on_update`;
--> statement-breakpoint
DROP TRIGGER `city_suggestions_counted_on_delete`;
--> statement-breakpoint
INSERT INTO `added_cities` (`city_id`, `name`, `region`, `country_code`, `latitude`, `longitude`, `population`, `city_search_id`, `updated_at`, `created_at`)
SELECT `city_id`, `name`, `region`, `country_code`, `latitude`, `longitude`, `population`, `id`, `updated_at`, `updated_at`
FROM `city_searches`
WHERE `status` = 'finished' AND `id` = (
	SELECT max(`latest`.`id`) FROM `city_searches` AS `latest` WHERE `latest`.`city_id` = `city_searches`.`city_id` AND `latest`.`status` = 'finished'
);
--> statement-breakpoint
INSERT INTO `city_counts` (`kind`, `count`) VALUES
	('suggested', (SELECT count(*) FROM `city_suggestions` WHERE `status` = 'waiting')),
	('added', (SELECT count(*) FROM `added_cities`));
--> statement-breakpoint
CREATE TRIGGER `city_suggestions_counted_on_insert` AFTER INSERT ON `city_suggestions` WHEN NEW.`status` = 'waiting' BEGIN
	UPDATE `city_counts` SET `count` = `count` + 1 WHERE `kind` = 'suggested';
END;
--> statement-breakpoint
CREATE TRIGGER `city_suggestions_counted_on_update` AFTER UPDATE OF `status` ON `city_suggestions`
WHEN OLD.`status` IS NOT NEW.`status` BEGIN
	UPDATE `city_counts` SET `count` = `count` + (NEW.`status` = 'waiting') - (OLD.`status` = 'waiting') WHERE `kind` = 'suggested';
END;
--> statement-breakpoint
CREATE TRIGGER `city_suggestions_counted_on_delete` AFTER DELETE ON `city_suggestions` WHEN OLD.`status` = 'waiting' BEGIN
	UPDATE `city_counts` SET `count` = `count` - 1 WHERE `kind` = 'suggested';
END;
--> statement-breakpoint
CREATE TRIGGER `added_cities_counted_on_insert` AFTER INSERT ON `added_cities` BEGIN
	UPDATE `city_counts` SET `count` = `count` + 1 WHERE `kind` = 'added';
END;
--> statement-breakpoint
CREATE TRIGGER `added_cities_counted_on_delete` AFTER DELETE ON `added_cities` BEGIN
	UPDATE `city_counts` SET `count` = `count` - 1 WHERE `kind` = 'added';
END;
