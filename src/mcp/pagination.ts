import { z } from "zod";
import { ToolFailure } from "./errors.js";

const cursorSchema = z.object({
  version: z.literal(1),
  offset: z.number().int().nonnegative(),
});

export function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ version: 1, offset }), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string | undefined): number {
  if (cursor === undefined) return 0;

  try {
    const parsed = cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
    return parsed.offset;
  } catch {
    throw new ToolFailure("INVALID_ARGUMENT", "The pagination cursor is invalid.");
  }
}
