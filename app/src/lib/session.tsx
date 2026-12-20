import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { ApiError, call } from './api';
import { readToken, readValue, writeToken, writeValue } from './storage';
import { SHOP } from './config';
import type { AlertsBrief, Deal, Item, Plan, Session, TasteBrief } from './types';

// Signing in: the app opens the shop's own sign-in (the same account as on the website) at
// /?view=app-login, which sends the shopper back with a short-lived shop token after "#token=".
// The server swaps that for an app sign-in that lasts 60 days.

const NATIVE_RETURN = 'ppoeesque://login';
const SIGNED_OUT: Session = { loggedIn: false, member: false, used: 0, limit: 3, left: 3 };

type Ctx = {
  ready: boolean;
  session: Session;
  saved: Map<string, Deal>;
  toast: string;
  showToast: (t: string) => void;
  signIn: () => Promise<void>;
  finishSignIn: (shopToken: string, mail?: MailProof | null) => Promise<boolean>;
  signOut: () => Promise<void>;
  api: <T>(path: string, body: object) => Promise<T>;
  setPlan: (p: Partial<Plan>) => void;
  /** item: the piece the listing was found for, which says more about the shopper's taste than its title. */
  toggleSave: (deal: Deal, item?: Item) => Promise<void>;
  /** Opening a listing at its shop says the shopper likes it. Only sent while taste learning is on. */
  noteOpen: (deal: Deal, item?: Item) => void;
  setTaste: (t: TasteBrief) => void;
  setAlerts: (a: AlertsBrief) => void;
};

const tasteOf = (it?: Item) => (it ? { category: it.category, color: it.color, hex: it.hex, pattern: it.pattern, styles: it.styles, gender: it.gender } : undefined);

const SessionContext = createContext<Ctx | null>(null);

export const tokenIn = (url: string | null | undefined) => {
  const m = /[#&?]token=([^&#]+)/.exec(url || '');
  return m ? decodeURIComponent(m[1]) : '';
};

/** The shop account's email, signed by the shop, for price alert emails. Kept on the phone only. */
export type MailProof = { email: string; sig: string };
const MAIL_KEY = 'ppq_mail';
export const mailIn = (url: string | null | undefined): MailProof | null => {
  const e = /[#&?]email=([^&#]+)/.exec(url || ''), s = /[#&?]esig=([0-9a-f]{64})(?:[&#]|$)/.exec(url || '');
  if (!e || !s) return null;
  try { return { email: decodeURIComponent(e[1]), sig: s[1] }; } catch { return null; }
};
export async function readMail(): Promise<MailProof | null> {
  try { const v = JSON.parse((await readValue(MAIL_KEY)) || 'null'); return v && typeof v.email === 'string' && typeof v.sig === 'string' ? v : null; } catch { return null; }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session>(SIGNED_OUT);
  const [saved, setSaved] = useState<Map<string, Deal>>(new Map());
  const [toast, setToast] = useState('');
  const token = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((t: string) => {
    setToast(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 3200);
  }, []);

  const signOut = useCallback(async () => {
    token.current = null;
    await writeToken(null);
    await writeValue(MAIL_KEY, null);
    setSession(SIGNED_OUT);
    setSaved(new Map());
  }, []);

  const api = useCallback(async <T,>(path: string, body: object): Promise<T> => {
    if (!token.current) throw new ApiError('login', 401);
    try {
      return await call<T>(path, body, token.current);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await signOut();
        showToast('Please sign in again.');
      }
      throw e;
    }
  }, [signOut, showToast]);

  const load = useCallback(async () => {
    if (!token.current) return;
    const data = await api<Session & { saved?: Deal[] }>('/api/session', {});
    setSession({ ...data });
    setSaved(new Map((data.saved || []).map(d => [d.id, d])));
  }, [api]);

  useEffect(() => {
    (async () => {
      token.current = await readToken();
      try { await load(); } catch { /* signed out or offline: shown as signed out */ }
      setReady(true);
    })();
  }, [load]);

  const finishSignIn = useCallback(async (shopToken: string, mail?: MailProof | null) => {
    try {
      const { token: appToken } = await call<{ token: string }>('/api/app-token', {}, shopToken);
      token.current = appToken;
      await writeToken(appToken);
      if (mail) await writeValue(MAIL_KEY, JSON.stringify(mail));
      await load();
      showToast("You're signed in");
      return true;
    } catch {
      showToast("Couldn't sign you in. Try again.");
      return false;
    }
  }, [load, showToast]);

  const signIn = useCallback(async () => {
    if (Platform.OS === 'web') {
      const back = `${window.location.origin}/app/login`;
      window.location.assign(`${SHOP}/?view=app-login&return=${encodeURIComponent(back)}`);
      return;
    }
    const r = await WebBrowser.openAuthSessionAsync(`${SHOP}/?view=app-login&return=${encodeURIComponent(NATIVE_RETURN)}`, NATIVE_RETURN);
    if (r.type === 'success') {
      const t = tokenIn(r.url);
      if (t) await finishSignIn(t, mailIn(r.url));
    }
  }, [finishSignIn]);

  const setPlan = useCallback((p: Partial<Plan>) => {
    setSession(s => ({ ...s, ...Object.fromEntries(Object.entries(p).filter(([k]) => ['used', 'limit', 'left', 'member', 'loggedIn'].includes(k))) }));
  }, []);

  const toggleSave = useCallback(async (deal: Deal, item?: Item) => {
    const adding = !saved.has(deal.id);
    const before = saved;
    const next = new Map(saved);
    if (adding) next.set(deal.id, deal); else next.delete(deal.id);
    setSaved(next);
    try {
      const data = await api<{ saved: Deal[] }>('/api/saved', adding ? { action: 'add', deal, item: tasteOf(item) } : { action: 'remove', id: deal.id });
      setSaved(new Map(data.saved.map(d => [d.id, d])));
      if (adding) showToast(session.alerts?.on !== false ? "Saved. We'll tell you if it gets cheaper." : 'Saved');
    } catch (e) {
      setSaved(before);
      showToast(e instanceof ApiError && e.message === 'too_many' ? 'Your saved list is full. Remove a few first.' : "Couldn't save that. Try again.");
    }
  }, [saved, api, showToast, session.alerts?.on]);

  const setTaste = useCallback((t: TasteBrief) => {
    setSession(s => ({ ...s, taste: { on: !!t.on, ready: !!t.ready, points: t.points || 0, need: t.need || 5 } }));
  }, []);

  const setAlerts = useCallback((a: AlertsBrief) => {
    setSession(s => ({ ...s, alerts: { on: !!a.on, fresh: a.fresh || 0 } }));
  }, []);

  const tasteOn = !!session.taste?.on;
  const noteOpen = useCallback((deal: Deal, item?: Item) => {
    if (!tasteOn) return;
    const d = { title: deal.title, source: deal.source, price: deal.price, currency: deal.currency, condition: deal.condition, group: deal.group, preloved: deal.preloved, designer: deal.designer };
    api('/api/taste', { action: 'open', deal: d, item: tasteOf(item) }).catch(() => { /* never in the shopper's way */ });
  }, [tasteOn, api]);

  const value = useMemo(() => ({ ready, session, saved, toast, showToast, signIn, finishSignIn, signOut, api, setPlan, toggleSave, noteOpen, setTaste, setAlerts }),
    [ready, session, saved, toast, showToast, signIn, finishSignIn, signOut, api, setPlan, toggleSave, noteOpen, setTaste, setAlerts]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const c = useContext(SessionContext);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}
