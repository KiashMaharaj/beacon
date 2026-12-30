'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { distanceKm } from './geo';
import { uid } from './id';
import { findMatches, type ScoredMatch } from './matching';
import { localKey } from './care';
import { DEMO_USER, demoAreas, demoPrefs, demoReports } from './demo-data';
import { getBrowserClient } from './supabase/client';
import * as repo from './supabase/repo';
import type { AdminUser } from './supabase/repo';
import { registerForPush } from './push';
import { supabaseAnonKey, supabaseUrl } from './config';
import type {
  AlertArea,
  Flag,
  NotificationPrefs,
  PetReport,
  Sighting,
  SpeciesFilter,
} from './types';
import type { NewReportInput } from './store-types';

export type { NewReportInput };

const DEMO_KEY = 'beacon.state.v1';
const ONBOARD_KEY = 'beacon.onboarded.v1';

interface Viewer {
  id: string;
  name: string;
  avatarUrl?: string | null;
  email?: string | null;
  isAdmin?: boolean;
}

interface DemoState {
  reports: PetReport[];
  areas: AlertArea[];
  prefs: NotificationPrefs;
  signedIn: boolean;
}

function defaultPrefs(userId: string): NotificationPrefs {
  return { userId, alertsEnabled: false, defaultRadiusKm: 3, speciesFilter: 'all' };
}

export interface SignUpInput {
  welcomeJourney?: 'owner' | 'business';
  name: string;
  email: string;
  password: string;
}

interface BeaconContextValue {
  ready: boolean;
  isLive: boolean;
  feedLoading:boolean; feedError:boolean; moreReports:boolean; refreshFeed:(more?:boolean)=>Promise<void>; pushError:string;
  user: Viewer;
  signedIn: boolean;
  isAdmin: boolean;
  onboarded: boolean;
  reports: PetReport[];
  areas: AlertArea[];
  prefs: NotificationPrefs;
  viewerLocation: { lat: number; lng: number } | null;

  // derived
  withDistance: (reports: PetReport[]) => PetReport[];
  getReport: (id: string) => PetReport | undefined;

  // auth
  signInDemo: (name?: string) => void;
  signUpWithEmail: (input: SignUpInput) => Promise<{ needsConfirmation: boolean }>;
  subscribeNewsletter: (email: string, source?: 'signup' | 'landing') => Promise<boolean>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  completeOAuth: () => Promise<boolean>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  completeOnboarding: () => void;
  setViewerLocation: (loc: { lat: number; lng: number } | null) => void;

  // reports & sightings
  createReport: (input: NewReportInput) => Promise<PetReport>;
  addSighting: (
    reportId: string,
    s: Omit<Sighting, 'id' | 'reportId' | 'createdAt'>,
  ) => Promise<void>;
  markReunited: (reportId: string) => Promise<void>;
  updateReport: (reportId: string, input: Partial<NewReportInput>) => Promise<void>;
  deleteReport: (reportId: string) => Promise<void>;
  deleteSighting: (reportId: string, sightingId: string) => Promise<void>;
  matchesForFound: (found: PetReport) => ScoredMatch[];
  notifyOwnerOfMatch: (foundId: string, missingId: string, score: number) => Promise<void>;

  // moderation
  flagReport: (reportId: string, reason: string) => Promise<void>;
  fetchFlags: () => Promise<Flag[]>;
  dismissFlag: (flagId: string) => Promise<void>;
  fetchAdminUsers: () => Promise<AdminUser[]>;

  // alerts
  updatePrefs: (patch: Partial<NotificationPrefs>) => Promise<void>;
  enableAlerts: () => Promise<void>;
  addArea: (area: Omit<AlertArea, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  updateArea: (id: string, patch: Partial<AlertArea>) => Promise<void>;
  removeArea: (id: string) => Promise<void>;
}

const BeaconContext = createContext<BeaconContextValue | null>(null);

export function BeaconProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => getBrowserClient(), []);
  const isLive = client !== null;

  const epoch=useRef(0);
 const cursor=useRef<PetReport>();
 const [feedLoading,setFeedLoading]=useState(isLive);
 const [feedError,setFeedError]=useState(false);
 const [moreReports,setMoreReports]=useState(false);
 const [pushError,setPushError]=useState('');
 const refreshFeed=useCallback(async(more=false)=>{
 if(!client)return;
 const generation=++epoch.current;
 try {
 setFeedLoading(true);
 const page=await repo.fetchReports(client,more?cursor.current:undefined);
 const id=location.pathname.match(/^\/pets\/([a-f0-9-]{36})(?:\/|$)/i)?.[1];
 const extra=!more&&id&&!page.some(r=>r.id===id)?await repo.fetchReports(client,undefined,id):[];
 if(generation!==epoch.current)return;
 cursor.current=page.at(-1);
 setMoreReports(page.length===25);
 setFeedError(false);
 setReports(prev=>more?[...prev,...page.filter(r=>!prev.some(x=>x.id===r.id))]:[...extra,...page]);
 } catch {if(generation===epoch.current)setFeedError(true)} finally {if(generation===epoch.current)setFeedLoading(false)}
 },[client]);
  const [reports, setReports] = useState<PetReport[]>(isLive ? [] : demoReports);
  const [areas, setAreas] = useState<AlertArea[]>(isLive ? [] : demoAreas);
  const [prefs, setPrefs] = useState<NotificationPrefs>(isLive ? defaultPrefs('') : demoPrefs);
  const [viewer, setViewer] = useState<Viewer>(DEMO_USER);
  const [session, setSession] = useState<Session | null>(null);
  const [demoSignedIn, setDemoSignedIn] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [ready, setReady] = useState(false);
  const [viewerLocation, setViewerLocationState] = useState<{ lat: number; lng: number } | null>(
    null,
  );

  const signedIn = isLive ? session != null : demoSignedIn;

  // Load a signed-in user's profile and data from Supabase.
  const loadLive = useCallback(
    async (s: Session) => {
      if (!client) return;
      const userId = s.user.id;
      const meta = s.user.user_metadata ?? {};
      const generation=++epoch.current;
      setReports([]);setMoreReports(false);setFeedError(false);setPushError('');
      setAreas([]);setPrefs(defaultPrefs(userId));setViewer({...DEMO_USER,id:userId,isAdmin:false});
      // Independent reads run together. refreshFeed increments the epoch once.
      const [profile, , ar, pr] = await Promise.all([
        repo.fetchProfile(client, userId),
        refreshFeed(),
        repo.fetchAreas(client, userId),
        repo.fetchPrefs(client, userId),
      ]);
      if (epoch.current !== generation + 1) return;
      setViewer({
        id: userId,
        name:
          profile?.full_name ??
          (meta.full_name as string | undefined) ??
          (meta.name as string | undefined) ??
          s.user.email?.split('@')[0] ??
          'Neighbour',
        avatarUrl: profile?.avatar_url ?? (meta.avatar_url as string | undefined) ?? null,
        email: s.user.email,
        isAdmin: profile?.is_admin ?? false,
      });
      setAreas(ar);
      setPrefs(pr ?? defaultPrefs(userId));
    },
    [client,refreshFeed],
  );

  // Boot: read onboarding flag, then either hydrate the demo store or resolve
  // the Supabase session.
  useEffect(() => {
    try {
      setOnboarded(window.localStorage.getItem(ONBOARD_KEY) === '1');
    } catch {
      /* storage unavailable */
    }

    if (!client) {
      try {
        const raw = window.localStorage.getItem(DEMO_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<DemoState>;
          if (parsed.reports) setReports(parsed.reports);
          if (parsed.areas) setAreas(parsed.areas);
          if (parsed.prefs) setPrefs(parsed.prefs);
          if (parsed.signedIn) setDemoSignedIn(true);
        }
      } catch {
        /* ignore corrupt storage */
      }
      setReady(true);
      return;
    }

    let active = true;
    // getSession and onAuthStateChange (INITIAL_SESSION) both fire on boot, so
    // dedupe by user id to avoid loading the whole feed twice - the double load
    // replaced every report object and made the list flash on first render.
    let loadedFor: string | null = null;
    const loadOnce = async (s: Session) => {
      if (!active || loadedFor === s.user.id) return;
      loadedFor = s.user.id;
      await loadLive(s);
    };
    client.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session) await loadOnce(data.session);
      setReady(true);
    });
    const { data: sub } = client.auth.onAuthStateChange(async (event, s) => {
      // A password-recovery link may land anywhere (root/home) and log the user
      // in; whenever we detect it, send them to the reset form instead.
      if (
        event === 'PASSWORD_RECOVERY' &&
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/auth/reset')
      ) {
        window.location.replace('/auth/reset');
        return;
      }
      setSession(s);
      if (s) {
        await loadOnce(s);
      } else {
        loadedFor = null; epoch.current++; setFeedLoading(false);setPrefs(defaultPrefs(""));
        setReports([]);
        setAreas([]);
        setViewer(DEMO_USER);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [client, loadLive]);

  // Persist the demo store between visits (demo mode only).
  useEffect(() => {
    if (isLive || !ready) return;
    try {
      const snapshot: DemoState = { reports, areas, prefs, signedIn: demoSignedIn };
      window.localStorage.setItem(DEMO_KEY, JSON.stringify(snapshot));
    } catch {
      /* private mode: non-fatal */
    }
  }, [isLive, ready, reports, areas, prefs, demoSignedIn]);

  const setViewerLocation = useCallback((loc: { lat: number; lng: number } | null) => {
    setViewerLocationState(loc);
  }, []);

  const withDistance = useCallback(
    (list: PetReport[]): PetReport[] => {
      if (!viewerLocation) return list.map((r) => ({ ...r, distanceKm: null }));
      return list.map((r) => ({
        ...r,
        distanceKm: r.location ? distanceKm(viewerLocation, r.location) : null,
      }));
    },
    [viewerLocation],
  );

  const getReport = useCallback((id: string) => reports.find((r) => r.id === id), [reports]);

  // ----- Auth ------------------------------------------------------------
  const signInDemo = useCallback((name?: string) => {
    setDemoSignedIn(true);
    if (name) {
      DEMO_USER.name = name;
      setViewer((v) => ({ ...v, name }));
    }
  }, []);

  const signUpWithEmail = useCallback(
    async ({ name, email, password, welcomeJourney }: SignUpInput) => {
      if (!client) {
        signInDemo(name);
        return { needsConfirmation: false };
      }
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name, welcome_journey: welcomeJourney },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      return { needsConfirmation: data.session == null };
    },
    [client, signInDemo],
  );

  // Marketing / newsletter opt-in. POPIA: only ever stores a genuine opt-in.
  // Idempotent (ignores an already-subscribed email). No-op in demo mode.
  const subscribeNewsletter = useCallback(
    async (email: string, source: 'signup' | 'landing' = 'landing'): Promise<boolean> => {
      const clean = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return false;
      if (!client) return true;
      const { error } = await client.from('newsletter_subscribers').upsert(
        { email: clean, source, consented: true, user_id: session?.user?.id ?? null },
        { onConflict: 'email', ignoreDuplicates: true },
      );
      return !error;
    },
    [client, session],
  );

  const signInWithEmail = useCallback(
    async ({ email, password }: { email: string; password: string }) => {
      if (!client) {
        signInDemo();
        return;
      }
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    [client, signInDemo],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!client) {
      signInDemo();
      return;
    }
    try { sessionStorage.removeItem("beacon.staff.started"); } catch {}
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  }, [client, signInDemo]);

  // Finish an OAuth / magic-link redirect. Runs on /auth/callback: exchanges the
  // PKCE `?code=` for a session using *this* client, so our own onAuthStateChange
  // fires and the provider's session state updates (a separate client instance
  // wouldn't notify us, leaving Guard to bounce the user back to /welcome).
  // Returns true once a session exists.
  const completeOAuth = useCallback(async (): Promise<boolean> => {
    if (!client) return false;
    if (typeof window === 'undefined') return false;

    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

    // The user explicitly declined at Google - no session is coming, bail fast.
    const err = params.get('error') || hashParams.get('error');
    if (err === 'access_denied') return false;

    // NOTE: any other `error` (e.g. invalid_request) is *not* treated as fatal.
    // The client's own detectSessionInUrl races to exchange the PKCE code with
    // our explicit exchange below; whichever loses reports an error, but the
    // winner still establishes a session. So we decide purely on whether a
    // session actually appears - which is what was landing while the old code
    // bounced users to /welcome on the loser's error.
    const code = params.get('code');
    let triedExplicit = false;

    for (let i = 0; i < 24; i += 1) {
      const { data } = await client.auth.getSession();
      if (data.session) {
        setSession(data.session);
        return true;
      }
      // Give detectSessionInUrl first crack; after ~2s with no session, try an
      // explicit exchange once as a fallback (covers cases where it didn't run).
      if (i === 5 && code && !triedExplicit) {
        triedExplicit = true;
        client.auth
          .exchangeCodeForSession(code)
          .then(({ data: d }) => {
            if (d?.session) setSession(d.session);
          })
          .catch(() => {
            /* the competing exchange handled it - ignore */
          });
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    return false;
  }, [client]);

  const signOut = useCallback(async () => {
    try { for (const key of ['beacon.lostDraft','beacon.lostPet','beacon.lostReport']) sessionStorage.removeItem(key); } catch {}
    if (client) await client.auth.signOut();
    setDemoSignedIn(false);
    setSession(null);
  }, [client]);

  const sendPasswordReset = useCallback(
    async (email: string) => {
      if (!client) return;
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset`,
      });
      if (error) throw error;
    },
    [client],
  );

  const deleteAccount = useCallback(async () => {
    if (client && session) {
      const res = await fetch(`${supabaseUrl}/functions/v1/delete-account`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: supabaseAnonKey,
        },
      });
      if (!res.ok) throw new Error('Could not delete your account. Please try again.');
      await client.auth.signOut();
    }
    try { localStorage.removeItem(localKey(session?.user.id ?? DEMO_USER.id)); } catch {}
    setDemoSignedIn(false);
    setSession(null);
  }, [client, session]);

  const completeOnboarding = useCallback(() => {
    setOnboarded(true);
    try {
      window.localStorage.setItem(ONBOARD_KEY, '1');
    } catch {
      /* non-fatal */
    }
  }, []);

  // ----- Reports & sightings --------------------------------------------
  const createReport = useCallback(
    async (input: NewReportInput): Promise<PetReport> => {
      if (client && session) {
        const profileLike = {
          id: viewer.id,
          full_name: viewer.name,
          avatar_url: viewer.avatarUrl ?? null,
          phone: null,
          is_admin: viewer.isAdmin ?? false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        const report = await repo.insertReport(client, profileLike, input);
        setReports((s) => [report, ...s]);
        return report;
      }

      const iso = new Date().toISOString();
      const report: PetReport = {
        id: uid('r'),
        reporterId: viewer.id,
        reporter: { id: viewer.id, name: viewer.name, avatarUrl: viewer.avatarUrl },
        kind: input.kind,
        status: 'active',
        name: input.name ?? null,
        species: input.species,
        breed: input.breed ?? null,
        colour: input.colour ?? null,
        age: input.age ?? null,
        size: input.size ?? null,
        description: input.description ?? null,
        photoUrl: input.photoUrl ?? null,
        lastSeenAt: input.lastSeenAt ?? iso,
        location: input.location ?? null,
        alertRadiusKm: input.alertRadiusKm ?? 3,
        stillHasPet: input.stillHasPet ?? null,
        notes: input.notes ?? null,
        contactPref: input.contactPref,
        contactValue: input.contactValue ?? null,
        contactConsent: input.contactPref !== "in_app" && !!input.contactConsent,
        createdAt: iso,
        updatedAt: iso,
        sightings: [],
      };
      setReports((s) => [report, ...s]);
      return report;
    },
    [client, session, viewer],
  );

  const addSighting = useCallback(
    async (reportId: string, s: Omit<Sighting, 'id' | 'reportId' | 'createdAt'>) => {
      if (client && session) {
        const saved = await repo.insertSighting(client, reportId, viewer.id, {
          seenAt: s.seenAt,
          location: s.location ?? null,
          photoUrl: s.photoUrl ?? null,
          notes: s.notes ?? null,
        });
        const withReporter: Sighting = {
          ...saved,
          reporter: { id: viewer.id, name: viewer.name },
        };
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? { ...r, sightings: [withReporter, ...(r.sightings ?? [])], updatedAt: saved.createdAt }
              : r,
          ),
        );
        return;
      }

      const sighting: Sighting = {
        ...s,
        id: uid('s'),
        reportId,
        createdAt: new Date().toISOString(),
      };
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, sightings: [sighting, ...(r.sightings ?? [])], updatedAt: sighting.createdAt }
            : r,
        ),
      );
    },
    [client, session, viewer],
  );

  const markReunited = useCallback(
    async (reportId: string) => {
      if (client && session) await repo.setReportStatus(client, reportId, 'reunited');
      const iso = new Date().toISOString();
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId ? { ...r, status: 'reunited', reunitedAt: iso, updatedAt: iso } : r,
        ),
      );
    },
    [client, session],
  );

  const deleteReport = useCallback(
    async (reportId: string) => {
      if (client && session) await repo.deleteReport(client, reportId);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    },
    [client, session],
  );

  const deleteSighting = useCallback(
    async (reportId: string, sightingId: string) => {
      if (client && session) await repo.deleteSighting(client, sightingId);
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, sightings: (r.sightings ?? []).filter((s) => s.id !== sightingId) }
            : r,
        ),
      );
    },
    [client, session],
  );

  const updateReport = useCallback(
    async (id: string, input: Partial<NewReportInput>) => {
      let resolvedPhoto = input.photoUrl;
      if (client && session) {
        const updated = await repo.updateReport(client, viewer.id, id, input);
        resolvedPhoto = updated.photoUrl;
      }
      const pick = <T,>(next: T | undefined, current: T): T => (next !== undefined ? next : current);
      setReports((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                name: pick(input.name, r.name),
                species: pick(input.species, r.species),
                breed: pick(input.breed, r.breed),
                colour: pick(input.colour, r.colour),
                age: pick(input.age, r.age),
                size: pick(input.size, r.size),
                description: pick(input.description, r.description),
                notes: pick(input.notes, r.notes),
                stillHasPet: pick(input.stillHasPet, r.stillHasPet),
                contactPref: pick(input.contactPref, r.contactPref),
                contactValue: pick(input.contactValue, r.contactValue),
                contactConsent: pick(input.contactConsent, r.contactConsent),
                alertRadiusKm: pick(input.alertRadiusKm, r.alertRadiusKm),
                lastSeenAt: pick(input.lastSeenAt, r.lastSeenAt),
                location: pick(input.location, r.location),
                photoUrl: input.photoUrl !== undefined ? resolvedPhoto ?? null : r.photoUrl,
                updatedAt: new Date().toISOString(),
              }
            : r,
        ),
      );
    },
    [client, session, viewer.id],
  );

  const flagReport = useCallback(
    async (reportId: string, reason: string) => {
      if (client && session) {
        try {
          await repo.insertFlag(client, reportId, viewer.id, reason);
        } catch {
          /* best-effort */
        }
      }
    },
    [client, session, viewer.id],
  );

  const fetchFlags = useCallback(async (): Promise<Flag[]> => {
    if (client && session) {
      try {
        return await repo.fetchFlags(client);
      } catch {
        return [];
      }
    }
    return [];
  }, [client, session]);

  const dismissFlag = useCallback(
    async (flagId: string) => {
      if (client && session) {
        try {
          await repo.deleteFlag(client, flagId);
        } catch {
          /* best-effort */
        }
      }
    },
    [client, session],
  );

  const fetchAdminUsers = useCallback(async (): Promise<AdminUser[]> => {
    if (client && session) {
      try {
        return await repo.fetchAdminUsers(client);
      } catch {
        return [];
      }
    }
    return [];
  }, [client, session]);

  const matchesForFound = useCallback(
    (found: PetReport) => findMatches(found, reports),
    [reports],
  );

  const notifyOwnerOfMatch = useCallback(
    async (foundId: string, missingId: string, score: number) => {
      if (client && session) {
        await repo.insertMatch(client, foundId, missingId, Math.round(score));
      } else throw Error('Sign in to suggest a match.');
    },
    [client, session],
  );

  // ----- Alerts ----------------------------------------------------------
  const updatePrefs = useCallback(
    async (patch: Partial<NotificationPrefs>) => {
      try{
        if(client && session)await repo.upsertPrefs(client,viewer.id,patch);
        setPrefs(p=>({...p,...patch}));setPushError('');
      }catch{setPushError('Preferences could not be saved. Please retry.')}
    },[client,session,viewer.id]);
 const enableAlerts=useCallback(async()=>{
    const token=await registerForPush().catch(()=>null);
    if(!token){setPushError('Push is unavailable. Check device permissions or browse Community for updates.');return}
    await updatePrefs({alertsEnabled:true,pushToken:token});
 },[updatePrefs]);

  const addArea = useCallback(
    async (area: Omit<AlertArea, 'id' | 'userId' | 'createdAt'>) => {
      if (client && session) {
        const saved = await repo.insertArea(client, viewer.id, area);
        setAreas((s) => [...s, saved]);
        return;
      }
      const newArea: AlertArea = {
        ...area,
        id: uid('a'),
        userId: viewer.id,
        createdAt: new Date().toISOString(),
      };
      setAreas((s) => [...s, newArea]);
    },
    [client, session, viewer.id],
  );

  const updateArea = useCallback(
    async (id: string, patch: Partial<AlertArea>) => {
      setAreas((s) => s.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      if (client && session) {
        try {
          await repo.updateAreaRow(client, id, patch);
        } catch {
          /* non-fatal */
        }
      }
    },
    [client, session],
  );

  const removeArea = useCallback(
    async (id: string) => {
      setAreas((s) => s.filter((a) => a.id !== id));
      if (client && session) {
        try {
          await repo.deleteAreaRow(client, id);
        } catch {
          /* non-fatal */
        }
      }
    },
    [client, session],
  );

  const value = useMemo<BeaconContextValue>(
    () => ({
      ready,
      isLive,
      user: viewer,
      signedIn,
      isAdmin: viewer.isAdmin === true,
      onboarded,
      reports,feedLoading,feedError,moreReports,refreshFeed,pushError,
      areas,
      prefs,
      viewerLocation,
      withDistance,
      getReport,
      signInDemo,
      signUpWithEmail,
      subscribeNewsletter,
      signInWithEmail,
      signInWithGoogle,
      completeOAuth,
      signOut,
      sendPasswordReset,
      deleteAccount,
      completeOnboarding,
      setViewerLocation,
      createReport,
      addSighting,
      markReunited,
      updateReport,
      deleteReport,
      deleteSighting,
      matchesForFound,
      notifyOwnerOfMatch,
      flagReport,
      fetchFlags,
      dismissFlag,
      fetchAdminUsers,
      updatePrefs,
      enableAlerts,
      addArea,
      updateArea,
      removeArea,
    }),
    [
      ready,
      isLive,
      viewer,
      signedIn,
      onboarded,
      reports,feedLoading,feedError,moreReports,refreshFeed,pushError,
      areas,
      prefs,
      viewerLocation,
      withDistance,
      getReport,
      signInDemo,
      signUpWithEmail,
      subscribeNewsletter,
      signInWithEmail,
      signInWithGoogle,
      completeOAuth,
      signOut,
      sendPasswordReset,
      deleteAccount,
      completeOnboarding,
      setViewerLocation,
      createReport,
      addSighting,
      markReunited,
      updateReport,
      deleteReport,
      deleteSighting,
      matchesForFound,
      notifyOwnerOfMatch,
      flagReport,
      fetchFlags,
      dismissFlag,
      fetchAdminUsers,
      updatePrefs,
      enableAlerts,
      addArea,
      updateArea,
      removeArea,
    ],
  );

  return <BeaconContext.Provider value={value}>{children}</BeaconContext.Provider>;
}

export function useBeacon(): BeaconContextValue {
  const ctx = useContext(BeaconContext);
  if (!ctx) throw new Error('useBeacon must be used within a BeaconProvider');
  return ctx;
}

export type { SpeciesFilter };
