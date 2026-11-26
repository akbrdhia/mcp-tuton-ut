import { convert } from "html-to-text";

export function htmlToText(value: string | null | undefined): string {
  if (!value) return "";

  return convert(value, {
    wordwrap: false,
    selectors: [{ selector: "a", options: { hideLinkHref: true } }],
  })
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function toIsoTimestamp(unixSeconds: number | null | undefined): string | null {
  if (unixSeconds === null || unixSeconds === undefined || unixSeconds <= 0) return null;
  return new Date(unixSeconds * 1_000).toISOString();
}
