CREATE TABLE IF NOT EXISTS `home` (
	`slug` text PRIMARY KEY,
	`name` text NOT NULL,
	`document` text NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `model` (
	`home_slug` text NOT NULL,
	`product_slug` text NOT NULL,
	`bytes` blob NOT NULL,
	CONSTRAINT `model_pk` PRIMARY KEY(`home_slug`, `product_slug`),
	CONSTRAINT `fk_model_home_slug_home_slug_fk` FOREIGN KEY (`home_slug`) REFERENCES `home`(`slug`) ON DELETE CASCADE
) STRICT;
