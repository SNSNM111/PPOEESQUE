import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession } from './session';
import { message } from './api';
import type { Deal, Taste, TasteMine } from './types';

// Taste learning, the same as "Your taste" on the website. With the shopper's yes, we learn what they
// like from the pieces they search, save and open, and pick pieces for them ("For you"). Words only:
// no photo is kept. Switching it off deletes what was learnt.

export type TasteOptions = { designers: string[]; styles: string[]; colors: string[] };
type Reply = { taste?: Taste; options?: TasteOptions; pieces?: Deal[]; error?: string };
type Status = 'idle' | 'loading' | 'done' | 'error';

type Ctx = {
  card: Taste | null;
  options: TasteOptions | null;
  pieces: Deal[];
  status: Status;
  busy: boolean;
  load: () => Promise<void>;
  picks: (again?: boolean) => Promise<void>;
  send: (action: 'on' | 'off' | 'reset', done?: string) => Promise<void>;
  setMine: (change: (m: TasteMine) => Partial<TasteMine>) => void;
};

const EMPTY: TasteMine = { designers: [], styles: [], colors: [], cond: '', who: '', budget: 0 };
const TasteContext = createContext<Ctx | null>(null);

export function TasteProvider({ children }: { children: ReactNode }) {
  const { session, api, setTaste, showToast } = useSession();
  const [card, setCard] = useState<Taste | null>(null);
  const [options, setOptions] = useState<TasteOptions | null>(null);
  const [pieces, setPieces] = useState<Deal[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [busy, setBusy] = useState(false);
  const country = session.country;
  const mineRef = useRef<TasteMine>(EMPTY);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loading = useRef(false);

  const take = useCallback((d: Reply) => {
    if (d.taste) {
      // The picks' reply carries the short form only: keep the card that is on screen.
      if (d.taste.mine || !d.taste.on) {
        setCard(d.taste);
        mineRef.current = d.taste.mine || EMPTY;
      }
      setTaste(d.taste);
    }
    if (d.options) setOptions(d.options);
  }, [setTaste]);

  const picks = useCallback(async (again = false) => {
    if (loading.current && !again) return;
    loading.current = true;
    setStatus('loading');
    try {
      const d = await api<Reply>('/api/taste', { action: 'foryou', country });
      take(d);
      setPieces(d.pieces || []);
      setStatus(d.error ? 'error' : 'done');
    } catch {
      setStatus('error');
    }
    loading.current = false;
  }, [api, country, take]);

  const load = useCallback(async () => {
    if (!session.loggedIn) return;
    try {
      const d = await api<Reply>('/api/taste', { action: 'get', country });
      take(d);
      if (d.taste?.on && d.taste.ready) await picks();
      else { setPieces([]); setStatus('idle'); }
    } catch (e) {
      showToast(message(e));
    }
  }, [session.loggedIn, api, country, take, picks, showToast]);

  const send = useCallback(async (action: 'on' | 'off' | 'reset', done?: string) => {
    setBusy(true);
    try {
      take(await api<Reply>('/api/taste', { action, country }));
      if (done) showToast(done);
      setPieces([]);
      setStatus('idle');
    } catch (e) {
      showToast(message(e));
    }
    setBusy(false);
  }, [api, country, take, showToast]);

  // What the shopper sets by hand shows at once and is saved a moment later, then the picks reload.
  const setMine = useCallback((change: (m: TasteMine) => Partial<TasteMine>) => {
    const mine = { ...mineRef.current, ...change(mineRef.current) };
    mineRef.current = mine;
    setCard(c => (c ? { ...c, mine } : c));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const d = await api<Reply>('/api/taste', { action: 'set', mine, country });
        if (mineRef.current === mine) take(d);
        if (d.taste?.ready) await picks(true);
      } catch (e) {
        showToast(message(e));
      }
    }, 700);
  }, [api, country, take, picks, showToast]);

  // Signed out: forget it all.
  useEffect(() => {
    if (session.loggedIn) return;
    setCard(null); setPieces([]); setStatus('idle'); mineRef.current = EMPTY;
  }, [session.loggedIn]);

  const value = useMemo(() => ({ card, options, pieces, status, busy, load, picks, send, setMine }),
    [card, options, pieces, status, busy, load, picks, send, setMine]);
  return <TasteContext.Provider value={value}>{children}</TasteContext.Provider>;
}

export function useTaste() {
  const c = useContext(TasteContext);
  if (!c) throw new Error('useTaste outside TasteProvider');
  return c;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
