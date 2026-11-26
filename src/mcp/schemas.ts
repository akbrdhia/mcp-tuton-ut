import { z } from "zod";

export const idSchema = z.number().int().positive().describe("Moodle record ID.");
export const limitSchema = z.number().int().min(1).max(50).default(10).describe("Maximum records to return.");
export const cursorSchema = z.string().min(1).max(512).optional().describe("Opaque pagination cursor.");
export const courseIdsSchema = z.array(idSchema).max(20).optional().describe("Optional course ID filters.");
export const daysSchema = z.number().int().min(1).max(90).default(7).describe("Number of days to look ahead.");
export const isoTimestampSchema = z.string().datetime().describe("ISO-8601 UTC timestamp.");
