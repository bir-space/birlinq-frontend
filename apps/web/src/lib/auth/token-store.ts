import type { AuthResponse, User } from "@birlinq/api";
import { isUsableToken } from "@birlinq/api";

/**
 * Token storage strategy (web):
 *  - access token: memory only (short-lived, 15 min)
 *  - refresh token: localStorage (pragmatic MVP choice; the backend rotates
 *    refresh tokens on every use and cascade-revokes on theft detection).
 *  - user snapshot: localStorage for instant hydration.
 *
 * When storage cannot be written (private mode, quota), the refresh token is
 * kept in memory instead, so the session survives until the tab closes rather
 * than ending at the first access-token expiry.
 *
 * Sign-out propagates across tabs: removing the refresh token fires a
 * `storage` event in every other tab, which drops its in-memory access token,
 * so a tab left open after "log out" stops being signed in.
 *
 * Every write and every read is validated. `localStorage.setItem(k, undefined)`
 * silently stores the string "undefined", which then goes out on the wire and
 * comes back as `422 refresh_token must be at least 32 characters` — guarding
 * both directions makes an already-poisoned browser heal on the next load.
 */

const REFRESH_KEY = "birlinq.refresh_token";
const USER_KEY = "birlinq.user";

let accessToken: string | null = null;
/** Only set while localStorage refuses writes; see `writeStorage`. */
let refreshFallback: string | null = null;

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l());
}

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Private mode / storage disabled.
    return null;
  }
}

/** False when the write did not land (quota or disabled storage). */
function writeStorage(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const tokenStore = {
  getAccessToken(): string | null {
    return isUsableToken(accessToken) ? accessToken : null;
  },

  /** Returns null for anything unusable, and evicts the bad value. */
  getRefreshToken(): string | null {
    const raw = readStorage(REFRESH_KEY) ?? refreshFallback;
    if (raw === null) return null;
    if (!isUsableToken(raw)) {
      refreshFallback = null;
      removeStorage(REFRESH_KEY);
      removeStorage(USER_KEY);
      return null;
    }
    return raw;
  },

  getUser(): User | null {
    const raw = readStorage(USER_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as User;
      return parsed && typeof parsed.id === "string" ? parsed : null;
    } catch {
      removeStorage(USER_KEY);
      return null;
    }
  },

  /**
   * Persist a verified sign-in. Callers must pass a `normalizeAuthResponse`
   * result, so the tokens are already known-good by construction.
   */
  setSession(auth: AuthResponse) {
    accessToken = auth.tokens.access_token;
    // Memory holds the token only while storage refuses it. On a failed
    // write the previous token is evicted too: storage is read first, and
    // presenting an already-rotated token trips the backend's theft
    // detection, which ends every session of the account.
    if (writeStorage(REFRESH_KEY, auth.tokens.refresh_token)) {
      refreshFallback = null;
    } else {
      removeStorage(REFRESH_KEY);
      refreshFallback = auth.tokens.refresh_token;
    }
    writeStorage(USER_KEY, JSON.stringify(auth.user));
    emit();
  },

  setUser(user: User) {
    // A write landing after sign-out (a request that was in flight) must
    // not put the user snapshot back.
    if (!this.hasSession()) return;
    writeStorage(USER_KEY, JSON.stringify(user));
    emit();
  },

  clear() {
    accessToken = null;
    refreshFallback = null;
    removeStorage(REFRESH_KEY);
    removeStorage(USER_KEY);
    emit();
  },

  /** True when we have at least a usable refresh token to try. */
  hasSession(): boolean {
    return Boolean(this.getAccessToken() ?? this.getRefreshToken());
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/**
 * Another tab signed out (or storage was wiped): this tab's access token
 * belongs to the same ended session, so drop it and let `AuthProvider` see
 * `hasSession() === false`. A changed value is a rotation by the other tab
 * and needs nothing — the next refresh reads the new token from storage.
 */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== window.localStorage) return;
    if (event.key !== REFRESH_KEY && event.key !== null) return;
    if (event.key === REFRESH_KEY && event.newValue !== null) return;
    accessToken = null;
    refreshFallback = null;
    emit();
  });
}
