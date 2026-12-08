-- A slug follows from a name only in code (slugOf), so saved Homes cannot be given one here: they go, with their Storeys and Rooms, and `pnpm seed` saves the sample Home again.
DELETE FROM "home";--> statement-breakpoint
ALTER TABLE "home" ADD COLUMN "slug" text NOT NULL;--> statement-breakpoint
ALTER TABLE "room" ADD COLUMN "slug" text NOT NULL;--> statement-breakpoint
ALTER TABLE "storey" ADD COLUMN "slug" text NOT NULL;--> statement-breakpoint
ALTER TABLE "home" ADD CONSTRAINT "home_slug_unique" UNIQUE("slug");--> statement-breakpoint
ALTER TABLE "room" ADD CONSTRAINT "room_storey_id_slug_unique" UNIQUE("storey_id","slug");--> statement-breakpoint
ALTER TABLE "storey" ADD CONSTRAINT "storey_home_id_slug_unique" UNIQUE("home_id","slug");