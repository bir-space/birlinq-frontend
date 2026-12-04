"use client";

import { useCallback, useEffect, useState } from "react";
import { useApi, usePlatform } from "@birlinq/platform";

/**
 * Web push subscription (backend D-034).
 *
 * Web-only on purpose, so it lives here and not in `@birlinq/core`: VAPID
 * subscriptions come out of a service worker, and React Native has none. A
 * native client would need FCM/APNs, which the backend does not expose.
 *
 * Most of the states below are answers to "why is there no button?". On a
 * phone that question has several honest answers, and each needs a different
 * instruction — see FE-009.
 */

export type PushState =
  | "loading"
  /** No VAPID key in the environment — a deployment gap, not a user's problem. */
  | "unconfigured"
  /**
   * The page is not on a secure origin, so the browser withholds the whole
   * API. Distinct from "unsupported" on purpose: the browser is perfectly
   * capable, the address is the problem — which is exactly what happens when
   * a phone opens the dev server over http://192.168.x.x.
   */
  | "insecure"
  /**
   * A WebView inside another app — Telegram, Instagram, a bank's browser.
   * Android WebView has no Push API, and on iOS the Share sheet that leads to
   * "Add to Home Screen" is missing. The fix is the same on both: leave.
   */
  | "in-app"
  /** iPhone below 16.4, where Web Push does not exist even once installed. */
  | "ios-outdated"
  /** The browser has no push at all. Nothing to offer. */
  | "unsupported"
  /** iOS Safari: push exists, but only once the site is on the Home Screen. */
  | "needs-install"
  | "denied"
  | "off"
  | "on";

export type PushPlatform = "ios" | "android" | "desktop";

export interface UsePush {
  state: PushState;
  platform: PushPlatform;
  /** Launched from the Home Screen rather than in a browser tab. */
  standalone: boolean;
  /** An enable/disable call is in flight. */
  busy: boolean;
  failed: boolean;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
}

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/** First iOS release with Web Push in Home Screen web apps. */
const IOS_PUSH_MIN = { major: 16, minor: 4 };

/**
 * The browser wants the VAPID key as bytes, not as the base64url it ships in.
 *
 * Built over an explicit ArrayBuffer: `Uint8Array.from` widens to
 * `Uint8Array<ArrayBufferLike>`, which `applicationServerKey` does not accept.
 */
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function detectPlatform(): PushPlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch points are what give it away.
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  if (isIos) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** Installed to the Home Screen / launched as an app rather than a browser tab. */
function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean })
    .standalone;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    iosStandalone === true
  );
}

/**
 * https, localhost or 127.0.0.1. Anything else — a LAN address in development,
 * most often — hides service workers entirely, and a browser that hid them
 * looks identical to one that never had them.
 */
function isSecureOrigin(): boolean {
  return typeof window !== "undefined" && window.isSecureContext;
}

function hasPushSupport(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/**
 * iOS version from the UA, or null when it is not there. An iPad in desktop
 * mode presents itself as a Mac and hides it; null means "assume current".
 */
function iosVersion(): { major: number; minor: number } | null {
  if (typeof navigator === "undefined") return null;
  const match = /OS (\d+)_(\d+)/.exec(navigator.userAgent);
  return match
    ? { major: Number(match[1]), minor: Number(match[2]) }
    : null;
}

function isIosOutdated(): boolean {
  const version = iosVersion();
  if (version === null) return false;
  return (
    version.major < IOS_PUSH_MIN.major ||
    (version.major === IOS_PUSH_MIN.major &&
      version.minor < IOS_PUSH_MIN.minor)
  );
}

/**
 * Android WebView marks itself with "; wv)". The apps listed wrap WebKit on
 * iOS under their own name and hide the Share sheet. Telegram and WhatsApp on
 * iOS use Safari's own view controller with Safari's UA, so they cannot be
 * told apart — the "needs-install" copy covers them by saying "open in
 * Safari".
 */
function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /;\s?wv\)/.test(ua) || /FBAN|FBAV|Instagram|Line\//i.test(ua);
}

/**
 * Why there is no button, before the browser is even asked.
 *
 * iOS is decided by where the page runs, not by whether the API is present:
 * a real Safari tab has no Push API and a real Home Screen app does, so the
 * two rules agree on devices — and deciding by `standalone` also makes a
 * desktop browser emulating an iPhone show the real iPhone scenario, which is
 * the only way to preview it without a phone. Null means "no objection".
 */
function blockedBeforeApi(platform: PushPlatform): PushState | null {
  if (platform === "ios") {
    if (isIosOutdated()) return "ios-outdated";
    if (!isStandalone()) return isInAppBrowser() ? "in-app" : "needs-install";
    return null;
  }
  if (hasPushSupport()) return null;
  // Only now is the UA consulted, so a WebView that happens to support push is
  // never turned away on the strength of a string.
  return isInAppBrowser() ? "in-app" : "unsupported";
}

async function registration(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register("/sw.js");
}

/**
 * Signing out has to end this browser's push subscription too: the backend
 * row belongs to the account, so the next person to sign in on this browser
 * (or nobody at all) would keep getting the previous owner's scan alerts.
 *
 * Best called while the session is still valid — the backend call needs
 * auth. The browser subscription is dropped even if that call fails: a dead
 * endpoint makes the backend's next send fail with 410, which ends delivery
 * on its own, so sign-out never waits on, or is blocked by, push.
 */
export function useDropPushOnSignOut(): () => Promise<void> {
  const api = useApi();
  const { isMock } = usePlatform();
  return useCallback(async () => {
    // The /mock preview shares the origin, and so the service worker, with
    // the real cabinet: its sign-out must not end the owner's real alerts.
    if (isMock) return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    let subscription: PushSubscription | null = null;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      subscription = (await reg?.pushManager.getSubscription()) ?? null;
    } catch {
      return; // no worker, no subscription to end
    }
    if (subscription === null) return;
    try {
      await api.push.unsubscribe(subscription.endpoint);
    } catch {
      // See above: the browser-side unsubscribe below still ends delivery.
    }
    try {
      await subscription.unsubscribe();
    } catch {
      // Nothing left to do from here; sign-out goes ahead regardless.
    }
  }, [api, isMock]);
}

export function usePush(): UsePush {
  const api = useApi();
  const [state, setState] = useState<PushState>("loading");
  const [platform, setPlatform] = useState<PushPlatform>("desktop");
  const [standalone, setStandalone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const detected = detectPlatform();
    setPlatform(detected);
    setStandalone(isStandalone());

    void (async () => {
      if (VAPID_PUBLIC_KEY === "") {
        if (process.env.NODE_ENV !== "production") {
          console.warn(
            "[push] NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set — the notifications card stays hidden."
          );
        }
        if (!cancelled) setState("unconfigured");
        return;
      }

      if (!isSecureOrigin()) {
        if (!cancelled) setState("insecure");
        return;
      }

      const blocked = blockedBeforeApi(detected);
      if (blocked !== null || !hasPushSupport()) {
        if (!cancelled) setState(blocked ?? "unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }

      const reg = await registration();
      const existing = await reg.pushManager.getSubscription();

      if (existing === null) {
        if (!cancelled) setState("off");
        return;
      }

      // Re-send on every load, as the backend asks: the same endpoint is updated
      // rather than duplicated, and a subscription the browser quietly rotated
      // is restored instead of going dark.
      try {
        await api.push.subscribe(
          existing.toJSON() as unknown as Parameters<typeof api.push.subscribe>[0]
        );
      } catch {
        // Offline or a 5xx — the local subscription is still good; keep the
        // toggle on rather than telling the owner push is off when it is not.
      }
      if (!cancelled) setState("on");
    })().catch(() => {
      if (!cancelled) setState("unsupported");
    });

    return () => {
      cancelled = true;
    };
  }, [api]);

  const enable = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }

      const reg = await registration();
      const subscription =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        }));

      await api.push.subscribe(
        subscription.toJSON() as unknown as Parameters<
          typeof api.push.subscribe
        >[0]
      );
      setState("on");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [api]);

  const disable = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    try {
      const reg = await registration();
      const subscription = await reg.pushManager.getSubscription();
      if (subscription !== null) {
        // Backend first: if it fails we keep the browser subscription, so the
        // owner is not left believing they unsubscribed while pushes continue.
        await api.push.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setState("off");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [api]);

  return { state, platform, standalone, busy, failed, enable, disable };
}
