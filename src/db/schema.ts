import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { UpstreamConfig } from "@/lib/types";

/**
 * Optional server side backup of connection profiles.
 * The app itself always works fully offline (localStorage / native
 * SharedPreferences); this table only powers the web preview and lets you keep
 * profiles across browsers.
 */
export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  mode: text("mode").notNull().default("manual"),
  upstream: jsonb("upstream").$type<UpstreamConfig | null>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ProfileRow = typeof profiles.$inferSelect;
export type NewProfileRow = typeof profiles.$inferInsert;
