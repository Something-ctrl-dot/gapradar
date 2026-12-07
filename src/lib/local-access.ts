export function isLocalRequest(req: Request): boolean {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  ) {
    return false;
  }

  try {
    const url = new URL(req.url);
    const allowed = ["localhost", "127.0.0.1"];

    if (!allowed.includes(url.hostname)) return false;

    const host = req.headers.get("host");

    if (host && host !== url.host) return false;

    const origin = req.headers.get("origin");

    if (origin && origin !== url.origin) return false;

    const referer = req.headers.get("referer");

    if (referer && new URL(referer).origin !== url.origin) {
      return false;
    }

    const site = req.headers.get("sec-fetch-site");

    if (site === "cross-site" || site === "same-site") {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}
