// The recipe link on its way into an `href`. The editor stores whatever was
// typed (SPEC "Felder": Original-Rezept, Blog, Thermomix, YouTube) and nothing
// validates it, so the plan card can't hand the field to the browser unseen:
// a link pasted without its scheme would read as a path inside the app, which
// behind Home Assistant's Ingress lands nowhere.

/** A scheme at the front, as `new URL` would recognise it. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** A host at the front: something dotted before the first slash, no spaces. */
const HOST = /^[^\s/]+\.[^\s/]+/;

/**
 * The link as an absolute web address, or null if there is nothing safe to
 * open. Only `http` and `https` come back — the field is free text, so it can
 * hold a note („steht im Kochbuch") or, in principle, a `javascript:` URL.
 */
export function recipeUrl(link: string | null | undefined): string | null {
  const raw = link?.trim();
  if (!raw) return null;

  const candidate = SCHEME.test(raw) ? raw : HOST.test(raw) ? `https://${raw}` : null;
  if (candidate === null) return null;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
}
