'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient, createServiceClient } from '../../../utils/supabase/server';
import { STORAGE_BUCKET } from '../../../lib/queries';
import { SITE_IMAGE_SLOTS } from '../../../lib/siteImageSlots';

async function requireAdmin() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  if (profile?.role !== 'admin') redirect('/');
  return supabase;
}

function bust() {
  revalidatePath('/admin/site-images');
  revalidatePath('/about');
  revalidatePath('/', 'layout');
}

function slotKey(form) {
  const key = String(form.get('key') || '').trim();
  return SITE_IMAGE_SLOTS.some((s) => s.key === key) ? key : '';
}

export async function saveSiteImage(form) {
  const supabase = await requireAdmin();
  const key = slotKey(form);
  const image_url = String(form.get('image_url') || '').trim();
  const image_storage_path = String(form.get('image_storage_path') || '').trim() || null;
  if (!key || !image_url) return { error: 'Missing photo slot or image.' };

  const prevPath = String(form.get('previous_storage_path') || '').trim();
  if (prevPath && prevPath !== image_storage_path) {
    try { await createServiceClient().storage.from(STORAGE_BUCKET).remove([prevPath]); } catch {}
  }

  const { error } = await supabase
    .from('site_images')
    .upsert(
      { key, image_url, image_storage_path, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  if (error) {
    console.error('saveSiteImage:', error.message);
    return { error: 'Could not save photo. Please try again.' };
  }
  bust();
  return { ok: true };
}

export async function saveSiteImagePlacement(form) {
  const supabase = await requireAdmin();
  const key = slotKey(form);
  if (!key) return { error: 'Unknown photo slot.' };
  const placement = String(form.get('placement') || '').trim() || null;

  const { error } = await supabase
    .from('site_images')
    .upsert({ key, placement, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) {
    console.error('saveSiteImagePlacement:', error.message);
    return { error: 'Could not save the note. Please try again.' };
  }
  bust();
  return { ok: true };
}

export async function removeSiteImage(form) {
  const supabase = await requireAdmin();
  const key = slotKey(form);
  if (!key) return { error: 'Unknown photo slot.' };

  const storagePath = String(form.get('image_storage_path') || '').trim();
  if (storagePath) {
    try { await createServiceClient().storage.from(STORAGE_BUCKET).remove([storagePath]); } catch {}
  }

  // Keep the row (and its placement note); just clear the image.
  const { error } = await supabase
    .from('site_images')
    .update({ image_url: null, image_storage_path: null, updated_at: new Date().toISOString() })
    .eq('key', key);
  if (error) {
    console.error('removeSiteImage:', error.message);
    return { error: 'Could not remove photo. Please try again.' };
  }
  bust();
  return { ok: true };
}
