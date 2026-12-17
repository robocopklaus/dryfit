CREATE TABLE "furnishing" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"room_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"pieces" jsonb NOT NULL,
	CONSTRAINT "furnishing_room_id_slug_unique" UNIQUE("room_id","slug")
);
--> statement-breakpoint
CREATE TABLE "product" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"home_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"width" integer NOT NULL,
	"depth" integer NOT NULL,
	"height" integer NOT NULL,
	"colour" text,
	CONSTRAINT "product_home_id_slug_unique" UNIQUE("home_id","slug")
);
--> statement-breakpoint
ALTER TABLE "furnishing" ADD CONSTRAINT "furnishing_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_home_id_home_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;