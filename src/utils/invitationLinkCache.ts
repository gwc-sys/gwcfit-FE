import type { Invitation } from "../types/saas";

type CachedInviteToken = {
  token: string;
  inviteUrl: string;
  savedAt: string;
};

const STORAGE_PREFIX = "pulsefit.invitation_tokens.v1";
const memoryCache = new Map<string, Record<string, CachedInviteToken>>();

function getScopeKey(userId?: string | null, gymId?: string | null): string {
  return `${STORAGE_PREFIX}:${userId || "anon"}:${gymId || "global"}`;
}

function readScopeMap(scopeKey: string): Record<string, CachedInviteToken> {
  const mem = memoryCache.get(scopeKey);
  if (mem) return mem;

  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(scopeKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CachedInviteToken>;
        if (parsed && typeof parsed === "object") {
          memoryCache.set(scopeKey, parsed);
          return parsed;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  const empty: Record<string, CachedInviteToken> = {};
  memoryCache.set(scopeKey, empty);
  return empty;
}

function writeScopeMap(scopeKey: string, map: Record<string, CachedInviteToken>): void {
  memoryCache.set(scopeKey, map);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(scopeKey, JSON.stringify(map));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function buildInvitationShareUrl(token: string, fallbackPath?: string | null): string {
  const cleanToken = token.trim();
  const queryPath = `/signup?token=${encodeURIComponent(cleanToken)}`;

  try {
    if (typeof window !== "undefined" && window.location?.origin && /^https?:\/\//i.test(window.location.origin)) {
      return `${window.location.origin}${queryPath}`;
    }
  } catch {
    // fallback below
  }

  if (fallbackPath && /^https?:\/\//i.test(fallbackPath)) {
    return fallbackPath;
  }
  return `https://pulsefit.app${queryPath}`;
}

export function rememberInvitationToken(
  params: {
    invitationId: string;
    token: string;
    inviteUrl?: string | null;
    userId?: string | null;
    gymId?: string | null;
  },
): CachedInviteToken {
  const scopeKey = getScopeKey(params.userId, params.gymId);
  const existing = { ...readScopeMap(scopeKey) };
  const entry: CachedInviteToken = {
    token: params.token.trim(),
    inviteUrl: buildInvitationShareUrl(params.token, params.inviteUrl),
    savedAt: new Date().toISOString(),
  };
  existing[params.invitationId] = entry;
  writeScopeMap(scopeKey, existing);
  return entry;
}

export function getRememberedInvitationToken(
  params: {
    invitationId: string;
    userId?: string | null;
    gymId?: string | null;
  },
): CachedInviteToken | null {
  const scopeKey = getScopeKey(params.userId, params.gymId);
  const map = readScopeMap(scopeKey);
  return map[params.invitationId] ?? null;
}

export function listRememberedInvitationTokens(params: {
  userId?: string | null;
  gymId?: string | null;
}): Array<CachedInviteToken & { invitationId: string }> {
  const scopeKey = getScopeKey(params.userId, params.gymId);
  const map = readScopeMap(scopeKey);
  return Object.entries(map)
    .map(([invitationId, entry]) => ({ invitationId, ...entry }))
    .sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
}

export function buildInvitationReferenceCode(invite: Pick<Invitation, "id" | "role">): string {
  const roleCodeMap: Record<string, string> = {
    receptionist: "REC",
    trainer: "TRN",
    member: "MEM",
    gym_owner: "OWN",
  };
  const suffix = invite.id.replace(/-/g, "").slice(0, 6).toUpperCase();
  const prefix = roleCodeMap[invite.role] || invite.role.slice(0, 3).toUpperCase();
  return `PLV-${prefix}-${suffix}`;
}

export function formatInvitationRecipient(invite: Pick<Invitation, "invited_name" | "phone" | "email">): {
  primary: string;
  secondary: string | null;
} {
  const name = invite.invited_name?.trim() || null;
  const phone = invite.phone?.trim() || null;
  const email = invite.email?.trim() || null;

  if (name && phone) {
    return { primary: name, secondary: phone };
  }
  if (name && email) {
    return { primary: name, secondary: email };
  }
  if (name) {
    return { primary: name, secondary: null };
  }
  if (phone) {
    return { primary: phone, secondary: null };
  }
  if (email) {
    return { primary: email, secondary: null };
  }
  return { primary: "Open invitation", secondary: null };
}

export type BulkMemberDraft = {
  id: string;
  phone: string;
  invited_name?: string;
};

export function normalizePhoneKey(phone: string): string {
  return phone.trim().replace(/[\s()-]/g, "");
}

export function isValidPhoneInput(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return phone.trim().length >= 7 && digits.length >= 7;
}

export function parseBulkMemberLines(raw: string): Array<{ phone: string; invited_name?: string }> {
  const seen = new Set<string>();
  const parsed: Array<{ phone: string; invited_name?: string }> = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // Support: "Aarav Sharma, +91 98765 11111" | "+91 98765 11111, Aarav Sharma" | "+91 98765 11111 - Aarav Sharma" | "+91 98765 11111"
    const segments = line
      .split(/\s*(?:,|;|\t|\|)\s*|\s+-\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length >= 2) {
      const firstIsPhone = isValidPhoneInput(segments[0]) && !/[a-zA-Z]{2,}/.test(segments[0]);
      const secondIsPhone = isValidPhoneInput(segments[1]) && !/[a-zA-Z]{2,}/.test(segments[1]);

      if (firstIsPhone && !secondIsPhone) {
        const key = normalizePhoneKey(segments[0]);
        if (!seen.has(key)) {
          seen.add(key);
          parsed.push({ phone: segments[0], invited_name: segments.slice(1).join(" ").trim() || undefined });
        }
        continue;
      }
      if (secondIsPhone && !firstIsPhone) {
        const key = normalizePhoneKey(segments[1]);
        if (!seen.has(key)) {
          seen.add(key);
          parsed.push({ phone: segments[1], invited_name: segments[0] || undefined });
        }
        continue;
      }
    }

    // Fallback: comma-separated list of phone numbers on a single line
    for (const part of segments) {
      if (!isValidPhoneInput(part)) continue;
      const key = normalizePhoneKey(part);
      if (!seen.has(key)) {
        seen.add(key);
        parsed.push({ phone: part });
      }
    }
  }

  return parsed;
}

export function parseBulkPhoneInput(raw: string): string[] {
  return parseBulkMemberLines(raw).map((entry) => entry.phone);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && (navigator as any)?.clipboard?.writeText) {
      await (navigator as any).clipboard.writeText(text);
      return true;
    }
  } catch {
    // try legacy web fallback below
  }

  try {
    if (typeof document !== "undefined" && document.body) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    }
  } catch {
    // ignore
  }
  return false;
}

export function extractPhoneDigitsFromText(raw?: string | null): string {
  if (!raw) return "";
  const match = raw.match(/\+?\d[\d\s()-]{6,}\d/);
  const source = match ? match[0] : raw;
  return source.replace(/\D/g, "");
}

export function buildInvitationShareMessage(params: {
  gymName?: string | null;
  code: string;
  shareUrl: string;
  recipientName?: string | null;
}): string {
  const gym = params.gymName?.trim() || "ZD Fitness";
  const cleanName = params.recipientName?.split("•")[0]?.trim() || null;
  const greeting = cleanName && !/^\+?\d[\d\s()-]{5,}$/.test(cleanName) ? `Hi ${cleanName}, you're` : "You're";
  return `${greeting} invited to join ${gym} on PulseFit!\n\nInvitation Code: ${params.code}\nJoin Link: ${params.shareUrl}`;
}

export function buildDirectShareUrls(params: {
  gymName?: string | null;
  code: string;
  shareUrl: string;
  recipientName?: string | null;
  phone?: string | null;
  email?: string | null;
}) {
  const gym = params.gymName?.trim() || "ZD Fitness";
  const subject = `You're invited to join ${gym} on PulseFit`;
  const message = buildInvitationShareMessage(params);
  const digits = extractPhoneDigitsFromText(params.phone || params.recipientName);
  const cleanEmail = params.email?.trim() || "";

  const encodedMessage = encodeURIComponent(message);
  const encodedSubject = encodeURIComponent(subject);
  const encodedUrl = encodeURIComponent(params.shareUrl);
  const encodedEmail = encodeURIComponent(cleanEmail);

  return {
    subject,
    message,
    whatsapp: digits
      ? `https://wa.me/${digits}?text=${encodedMessage}`
      : `https://wa.me/?text=${encodedMessage}`,
    gmail: `https://mail.google.com/mail/?view=cm&fs=1${cleanEmail ? `&to=${encodedEmail}` : ""}&su=${encodedSubject}&body=${encodedMessage}`,
    email: `mailto:${cleanEmail}?subject=${encodedSubject}&body=${encodedMessage}`,
    sms: digits ? `sms:${digits}?body=${encodedMessage}` : `sms:?body=${encodedMessage}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedMessage}`,
  };
}

export async function openDirectShareUrl(
  url: string,
  linkingOpenUrl?: ((target: string) => Promise<unknown>) | null,
): Promise<boolean> {
  try {
    if (typeof window !== "undefined" && typeof window.open === "function") {
      if (url.startsWith("mailto:") || url.startsWith("sms:")) {
        window.location.href = url;
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
      return true;
    }
  } catch {
    // fallback to native Linking
  }

  try {
    if (typeof linkingOpenUrl === "function") {
      await linkingOpenUrl(url);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}
