CREATE TABLE "home" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"storey_id" uuid NOT NULL,
	"name" text NOT NULL,
	"geometry" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storey" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"home_id" uuid NOT NULL,
	"name" text NOT NULL,
	"elevation" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room" ADD CONSTRAINT "room_storey_id_storey_id_fk" FOREIGN KEY ("storey_id") REFERENCES "public"."storey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storey" ADD CONSTRAINT "storey_home_id_home_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;