// Beacon - Supabase data access for live mode.
//
import type { Database } from '@/lib/database.types';
import { mapArea, mapReport } from '@/lib/mappers';
import type { AlertArea, NotificationPrefs, PetReport, Sighting } from '@/lib/types';
import type { NewReportInput } from '@/lib/store-types';
import type { getBrowserClient } from '@/lib/supabase/client';

// Exact client type produced by the app, so query builders infer table rows
// correctly (SupabaseClient<Database> with defaults does not line up).
type Client = NonNullable<ReturnType<typeof getBrowserClient>>;
type ProfileRow = Database['public']['Tables']['profiles']['Row'];

export async function fetchReports(
  client: Client,
  cursor?: PetReport,
  target?: string,
): Promise<PetReport[]> {
  const { data, error } = await client.rpc(
    'community_reports',
    target ? { target } : cursor ? { before_time: cursor.createdAt, before_id: cursor.id } : {},
  );
  if (error || !data) throw Error('Reports unavailable');
  if (!data.length) return [];
  const result = await client
    .from('sightings')
    .select('id,report_id,seen_at,lat,lng,location_label,photo_url,notes,created_at')
    .in(
      'report_id',
      data.map((r) => r.id),
    )
    .order('seen_at', { ascending: false })
    .limit(250);
  if (result.error) throw Error('Sightings unavailable');
  return data.map((r) =>
    mapReport(
      { ...r, photo_url: r.has_photo ? '/api/report-photo/' + r.id : null },
      null,
      (result.data ?? [])
        .filter((s) => s.report_id === r.id)
        .map((s) => ({
          ...s,
          reporter_id: null,
          photo_url: s.photo_url ? '/api/report-photo/' + s.id + '?sighting=1' : null,
        })),
    ),
  );
}

export async function fetchAreas(client: Client, userId: string): Promise<AlertArea[]> {
  const { data } = await client
    .from('alert_areas')
    .select('id,user_id,label,lat,lng,radius_km,species_filter,is_active,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  return (data ?? []).map(mapArea);
}

export async function fetchPrefs(
  client: Client,
  userId: string,
): Promise<NotificationPrefs | null> {
  const { data } = await client
    .from('notification_prefs')
    .select('user_id,alerts_enabled,default_radius_km,species_filter')
    .eq('user_id', userId)
    .maybeSingle();
  if (!data) return null;
  return {
    userId: data.user_id,
    alertsEnabled: data.alerts_enabled,

    defaultRadiusKm: Number(data.default_radius_km),
    speciesFilter: data.species_filter,
  };
}

export async function fetchProfile(
  client: Client,
  userId: string,
): Promise<Pick<ProfileRow, 'id' | 'full_name' | 'avatar_url' | 'is_admin'> | null> {
  const { data } = await client
    .from('profiles')
    .select('id,full_name,avatar_url,is_admin')
    .eq('id', userId)
    .maybeSingle();
  return data ?? null;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } {
  const [meta, b64] = dataUrl.split(',');
  const mime = /data:(.*?);/.exec(meta)?.[1] ?? 'image/jpeg';
  const ext = (mime.split('/')[1] ?? 'jpg').replace('jpeg', 'jpg');
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return { blob: new Blob([arr], { type: mime }), ext };
}

/** Upload a data-URL photo into the caller's storage folder, keep the legacy locator format for a private object. */
export async function uploadPhoto(
  client: Client,
  userId: string,
  dataUrl: string,
): Promise<string> {
  const { blob, ext } = dataUrlToBlob(dataUrl);
  if (blob.type !== 'image/jpeg' || blob.size > 8388608) throw Error('Choose a JPEG up to 8 MB.');
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await client.storage
    .from('pet-photos')
    .upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) throw error;
  return client.storage.from('pet-photos').getPublicUrl(path).data.publicUrl;
}

/** If the photo is a freshly-picked data URL, push it to storage first. */
async function resolvePhoto(
  client: Client,
  userId: string,
  photoUrl?: string | null,
): Promise<string | null> {
  if (!photoUrl) return null;
  if (photoUrl.startsWith('data:')) return uploadPhoto(client, userId, photoUrl);
  throw Error('Choose a new photo from this device.');
}

export async function insertReport(
  client: Client,
  reporter: ProfileRow,
  input: NewReportInput,
): Promise<PetReport> {
  const photo_url = await resolvePhoto(client, reporter.id, input.photoUrl);
  const { data, error } = await client
    .from('pet_reports')
    .insert({
      reporter_id: reporter.id,
      kind: input.kind,
      name: input.name ?? null,
      species: input.species,
      breed: input.breed ?? null,
      colour: input.colour ?? null,
      age: input.age ?? null,
      size: input.size ?? null,
      description: input.description ?? null,
      photo_url,
      last_seen_at: input.lastSeenAt ?? new Date().toISOString(),
      last_seen_lat: input.location?.lat ?? null,
      last_seen_lng: input.location?.lng ?? null,
      location_label: input.location?.label ?? null,
      alert_radius_km: input.alertRadiusKm ?? 3,
      still_has_pet: input.stillHasPet ?? null,
      notes: input.notes ?? null,
      contact_pref: input.contactPref,
      contact_value: input.contactValue ?? null,
      contact_consent: input.contactConsent ?? false,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not create report');
  return mapReport(
    { ...data, photo_url: data.photo_url ? '/api/report-photo/' + data.id : null },
    reporter,
    [],
  );
}

export async function insertSighting(
  client: Client,
  reportId: string,
  userId: string,
  s: {
    seenAt: string;
    location?: { lat: number; lng: number; label?: string } | null;
    photoUrl?: string | null;
    notes?: string | null;
  },
): Promise<Sighting> {
  const photo_url = await resolvePhoto(client, userId, s.photoUrl);
  const { data, error } = await client
    .from('sightings')
    .insert({
      report_id: reportId,
      reporter_id: userId,
      seen_at: s.seenAt,
      lat: s.location?.lat ?? null,
      lng: s.location?.lng ?? null,
      location_label: s.location?.label ?? null,
      photo_url,
      notes: s.notes ?? null,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not send sighting');
  return {
    id: data.id,
    reportId: data.report_id,
    seenAt: data.seen_at,
    location:
      data.lat != null && data.lng != null
        ? { lat: data.lat, lng: data.lng, label: data.location_label ?? undefined }
        : null,
    photoUrl: data.photo_url ? '/api/report-photo/' + data.id + '?sighting=1' : null,
    notes: data.notes,
    createdAt: data.created_at,
  };
}

export async function updateReport(
  client: Client,
  userId: string,
  id: string,
  input: Partial<NewReportInput>,
): Promise<PetReport> {
  const patch: Database['public']['Tables']['pet_reports']['Update'] = {};
  if (input.name !== undefined) patch.name = input.name ?? null;
  if (input.species !== undefined) patch.species = input.species;
  if (input.breed !== undefined) patch.breed = input.breed ?? null;
  if (input.colour !== undefined) patch.colour = input.colour ?? null;
  if (input.age !== undefined) patch.age = input.age ?? null;
  if (input.size !== undefined) patch.size = input.size ?? null;
  if (input.description !== undefined) patch.description = input.description ?? null;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.stillHasPet !== undefined) patch.still_has_pet = input.stillHasPet ?? null;
  if (input.contactPref !== undefined || input.contactValue !== undefined || input.contactConsent !== undefined) {
    const revoke = input.contactPref === 'in_app' || input.contactConsent === false;
    if (!revoke && (!input.contactPref || !input.contactValue?.trim() || input.contactConsent !== true))
      throw Error('Confirm contact sharing before saving.');
    patch.contact_pref = revoke ? 'in_app' : input.contactPref;
    patch.contact_value = revoke ? null : input.contactValue!.trim();
    patch.contact_consent = !revoke;
    patch.confirm_contact_change = !revoke;
  }
  if (input.alertRadiusKm !== undefined) patch.alert_radius_km = input.alertRadiusKm ?? null;
  if (input.lastSeenAt !== undefined) patch.last_seen_at = input.lastSeenAt ?? null;
  if (input.location !== undefined) {
    patch.last_seen_lat = input.location?.lat ?? null;
    patch.last_seen_lng = input.location?.lng ?? null;
    patch.location_label = input.location?.label ?? null;
  }
  if (input.photoUrl !== undefined && !input.photoUrl?.startsWith('/api/report-photo/')) {
    patch.photo_url = await resolvePhoto(client, userId, input.photoUrl);
  }

  const { data, error } = await client
    .from('pet_reports')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not update report');
  return mapReport(
    { ...data, photo_url: data.photo_url ? '/api/report-photo/' + data.id : null },
    null,
    [],
  );
}

export async function setReportStatus(
  client: Client,
  reportId: string,
  status: PetReport['status'],
): Promise<void> {
  const patch: Database['public']['Tables']['pet_reports']['Update'] = { status };
  if (status === 'reunited') patch.reunited_at = new Date().toISOString();
  const { error } = await client
    .from('pet_reports')
    .update(patch)
    .eq('id', reportId)
    .select('id')
    .single();
  if (error) throw error;
}

export async function insertArea(
  client: Client,
  userId: string,
  area: Omit<AlertArea, 'id' | 'userId' | 'createdAt'>,
): Promise<AlertArea> {
  const { data, error } = await client
    .from('alert_areas')
    .insert({
      user_id: userId,
      label: area.label,
      lat: area.lat,
      lng: area.lng,
      radius_km: area.radiusKm,
      species_filter: area.speciesFilter,
      is_active: area.isActive,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not add area');
  return mapArea(data);
}

export async function updateAreaRow(
  client: Client,
  id: string,
  patch: Partial<AlertArea>,
): Promise<void> {
  const { error } = await client
    .from('alert_areas')
    .update({
      label: patch.label,
      lat: patch.lat,
      lng: patch.lng,
      radius_km: patch.radiusKm,
      species_filter: patch.speciesFilter,
      is_active: patch.isActive,
    })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteAreaRow(client: Client, id: string): Promise<void> {
  const { error } = await client.from('alert_areas').delete().eq('id', id);
  if (error) throw error;
}

export async function upsertPrefs(
  client: Client,
  userId: string,
  patch: Partial<NotificationPrefs>,
): Promise<void> {
  const { error } = await client.from('notification_prefs').upsert({
    user_id: userId,
    ...(patch.alertsEnabled != null ? { alerts_enabled: patch.alertsEnabled } : {}),
    ...(patch.defaultRadiusKm != null ? { default_radius_km: patch.defaultRadiusKm } : {}),
    ...(patch.speciesFilter != null ? { species_filter: patch.speciesFilter } : {}),
    ...(patch.pushToken !== undefined ? { push_token: patch.pushToken } : {}),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** Delete a report (owner or admin, enforced by RLS). Cascades to sightings. */
export async function deleteReport(client: Client, id: string): Promise<void> {
  const { error } = await client.from('pet_reports').delete().eq('id', id).select('id').single();
  if (error) throw error;
}

/** Delete a single sighting (owner or admin, enforced by RLS). */
export async function deleteSighting(client: Client, id: string): Promise<void> {
  const { error } = await client.from('sightings').delete().eq('id', id).select('id').single();
  if (error) throw error;
}

/** Flag a report for moderation (any signed-in user). */
export async function insertFlag(
  client: Client,
  reportId: string,
  userId: string,
  reason: string,
): Promise<void> {
  const { error } = await client
    .from('flags')
    .insert({ report_id: reportId, reporter_id: userId, reason });
  if (error) throw error;
}

/** Load all flags (admin only, enforced by RLS). */
export async function fetchFlags(
  client: Client,
): Promise<{ id: string; reportId: string; reason: string | null; createdAt: string }[]> {
  const { data } = await client.from('flags').select('*').order('created_at', { ascending: false });
  return (data ?? []).map((f) => ({
    id: f.id,
    reportId: f.report_id,
    reason: f.reason,
    createdAt: f.created_at,
  }));
}

/** Dismiss (delete) a flag (admin only, enforced by RLS). */
export async function deleteFlag(client: Client, id: string): Promise<void> {
  const { error } = await client.from('flags').delete().eq('id', id);
  if (error) throw error;
}

/** Record a smart-match suggestion so the owner sees it. Best-effort. */
export async function insertMatch(
  client: Client,
  foundReportId: string,
  missingReportId: string,
  score: number,
): Promise<void> {
  const { error } = await client
    .from('matches')
    .upsert(
      { found_report_id: foundReportId, missing_report_id: missingReportId, score },
      { onConflict: 'found_report_id,missing_report_id', ignoreDuplicates: true },
    );
  if (error) throw error;
}

export type AdminUser = {
  id: string;
  email: string;
  fullName: string | null;
  isAdmin: boolean;
  createdAt: string;
  reportsCount: number;
};

/** List everyone who has signed up (admin only, enforced inside the RPC). */
export async function fetchAdminUsers(client: Client): Promise<AdminUser[]> {
  const { data, error } = await client.rpc('admin_list_users');
  if (error) throw error;
  return (data ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    isAdmin: u.is_admin,
    createdAt: u.created_at,
    reportsCount: Number(u.reports_count ?? 0),
  }));
}
