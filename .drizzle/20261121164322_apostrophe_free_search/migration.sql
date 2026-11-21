-- A search drops the apostrophes it holds, so that Jays, Jay's and Jay´s find each other. These indexes drop them too.
DROP TRIGGER `restaurants_searchable_on_insert`;
--> statement-breakpoint
DROP TRIGGER `restaurants_searchable_on_update`;
--> statement-breakpoint
DROP TRIGGER `locations_searchable_on_update`;
--> statement-breakpoint
DROP TRIGGER `users_searchable_on_insert`;
--> statement-breakpoint
DROP TRIGGER `users_searchable_on_update`;
--> statement-breakpoint
DELETE FROM `restaurant_search`;
--> statement-breakpoint
INSERT INTO `restaurant_search` (`rowid`, `name`, `city`)
SELECT `restaurants`.`id`, replace(replace(replace(replace(replace(replace(`restaurants`.`name`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', ''), replace(replace(replace(replace(replace(replace(`locations`.`city`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', '')
FROM `restaurants` JOIN `locations` ON `locations`.`id` = `restaurants`.`location_id`;
--> statement-breakpoint
CREATE TRIGGER `restaurants_searchable_on_insert` AFTER INSERT ON `restaurants` BEGIN
	INSERT INTO `restaurant_search` (`rowid`, `name`, `city`)
	VALUES (NEW.`id`, replace(replace(replace(replace(replace(replace(NEW.`name`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', ''), (SELECT replace(replace(replace(replace(replace(replace(`city`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', '') FROM `locations` WHERE `id` = NEW.`location_id`));
END;
--> statement-breakpoint
CREATE TRIGGER `restaurants_searchable_on_update` AFTER UPDATE OF `name`, `location_id` ON `restaurants` BEGIN
	UPDATE `restaurant_search` SET `name` = replace(replace(replace(replace(replace(replace(NEW.`name`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', ''), `city` = (SELECT replace(replace(replace(replace(replace(replace(`city`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', '') FROM `locations` WHERE `id` = NEW.`location_id`)
	WHERE `rowid` = NEW.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER `locations_searchable_on_update` AFTER UPDATE OF `city` ON `locations` BEGIN
	UPDATE `restaurant_search` SET `city` = replace(replace(replace(replace(replace(replace(NEW.`city`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', '') WHERE `rowid` IN (SELECT `id` FROM `restaurants` WHERE `location_id` = NEW.`id`);
END;
--> statement-breakpoint
DELETE FROM `user_search`;
--> statement-breakpoint
INSERT INTO `user_search` (`rowid`, `username`, `fullname`, `email`) SELECT `id`, `username`, replace(replace(replace(replace(replace(replace(`fullname`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', ''), `email` FROM `users`;
--> statement-breakpoint
CREATE TRIGGER `users_searchable_on_insert` AFTER INSERT ON `users` BEGIN
	INSERT INTO `user_search` (`rowid`, `username`, `fullname`, `email`) VALUES (NEW.`id`, NEW.`username`, replace(replace(replace(replace(replace(replace(NEW.`fullname`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', ''), NEW.`email`);
END;
--> statement-breakpoint
CREATE TRIGGER `users_searchable_on_update` AFTER UPDATE OF `username`, `fullname`, `email` ON `users` BEGIN
	UPDATE `user_search` SET `username` = NEW.`username`, `fullname` = replace(replace(replace(replace(replace(replace(NEW.`fullname`, '''', ''), '’', ''), '‘', ''), '´', ''), '`', ''), 'ʼ', ''), `email` = NEW.`email` WHERE `rowid` = NEW.`id`;
END;
