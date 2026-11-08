// Invite links. The https link opens the web invite page (it already works);
// the smartaqua:// link opens this app. App Links for https come later, after
// the Vercel deploy and assetlinks.json (decision E).
export const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;

export function inviteBaseUrl() {
  return (process.env.EXPO_PUBLIC_INVITE_BASE_URL || '').replace(/\/+$/, '');
}

export function inviteLinks(path: string, token: string, base = inviteBaseUrl()) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const origin = base.replace(/\/+$/, '');
  return {
    https: origin ? `${origin}${normalizedPath}` : normalizedPath,
    app: `smartaqua://invite/${encodeURIComponent(token)}`,
  };
}

/** Accepts a bare token, smartaqua://invite/<t>, smartaquamobile://invite/<t>, or an https …/invite/<t> link. */
export function parseInviteToken(input: string): string | null {
  const text = input.trim();
  const match = /(?:^|\/)invite\/([^/?#\s]+)/.exec(text);
  const candidate = match ? decodeURIComponent(match[1]) : text;
  return INVITE_TOKEN_PATTERN.test(candidate) ? candidate : null;
}
