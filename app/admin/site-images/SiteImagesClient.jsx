'use client';
import React, { useState, useRef } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '../../../utils/supabase/client';
import { convertToWebp, isImageFile, MAX_UPLOAD_BYTES } from '../../../utils/image';
import { saveSiteImage, saveSiteImagePlacement, removeSiteImage } from './actions';

const STORAGE_BUCKET = 'project-images';

export default function SiteImagesClient({ initial }) {
  const router = useRouter();
  const [flash, setFlash] = useState('');
  const supabase = createClient();

  return (
    <div className="admin-card-wrap">
      {flash && <div className="form-flash">{flash}</div>}
      <div className="cover-grid">
        {initial.map((slot) => (
          <SlotCard
            key={slot.key}
            slot={slot}
            supabase={supabase}
            onSaved={(msg) => { setFlash(msg); router.refresh(); }}
          />
        ))}
      </div>
    </div>
  );
}

function SlotCard({ slot, supabase, onSaved }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [placement, setPlacement] = useState(slot.placement || '');

  async function handleFile(file) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      if (!isImageFile(file)) throw new Error('Not an image file.');
      if (file.size > MAX_UPLOAD_BYTES) throw new Error('File too large (max 50 MB).');

      const blob = await convertToWebp(file);
      const path = `site-images/${slot.key}-${crypto.randomUUID()}.webp`;

      const { error: upErr } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(path, blob, { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
      if (!pub?.publicUrl) throw new Error('No public URL returned.');

      const fd = new FormData();
      fd.set('key', slot.key);
      fd.set('image_url', pub.publicUrl);
      fd.set('image_storage_path', path);
      if (slot.image_storage_path) fd.set('previous_storage_path', slot.image_storage_path);
      const res = await saveSiteImage(fd);
      if (res?.error) throw new Error(res.error);

      onSaved(`Updated photo: ${slot.name}.`);
    } catch (err) {
      setError(err?.message || 'Upload failed.');
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function onRemove() {
    if (!confirm(`Remove the photo for "${slot.name}"? It will fall back to the default.`)) return;
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.set('key', slot.key);
      if (slot.image_storage_path) fd.set('image_storage_path', slot.image_storage_path);
      const res = await removeSiteImage(fd);
      if (res?.error) throw new Error(res.error);
      onSaved(`Removed photo: ${slot.name}.`);
    } catch (err) {
      setError(err?.message || 'Could not remove.');
    }
    setBusy(false);
  }

  async function onSavePlacement() {
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.set('key', slot.key);
      fd.set('placement', placement);
      const res = await saveSiteImagePlacement(fd);
      if (res?.error) throw new Error(res.error);
      onSaved(`Saved note for: ${slot.name}.`);
    } catch (err) {
      setError(err?.message || 'Could not save the note.');
    }
    setBusy(false);
  }

  const shown = slot.image_url || slot.fallback;

  return (
    <div className="cover-card">
      <label
        className="cover-thumb"
        onDrop={(e) => { e.preventDefault(); handleFile(e.dataTransfer.files?.[0]); }}
        onDragOver={(e) => e.preventDefault()}
        title="Click or drag an image to replace"
      >
        {shown ? (
          <Image src={shown} alt={slot.name} fill sizes="(max-width: 900px) 100vw, 300px" style={{ objectFit: 'cover' }} />
        ) : (
          <span className="cover-ph">No image</span>
        )}
        {busy && <span className="cover-busy">Working…</span>}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => handleFile(e.target.files?.[0])}
          disabled={busy}
          style={{ display: 'none' }}
        />
      </label>
      <div className="cover-meta">
        <div className="strong">{slot.name}</div>
        <div className="mono small" style={{ color: slot.image_url ? 'var(--warm-deep)' : 'var(--ink-3)' }}>
          {slot.image_url ? 'Custom photo' : 'Using default'}
        </div>

        <div className="field" style={{ marginTop: 10 }}>
          <label>Where it appears / what it shows</label>
          <textarea
            rows={3}
            value={placement}
            onChange={(e) => setPlacement(e.target.value)}
            disabled={busy}
          />
        </div>

        {error && <div className="form-error" style={{ marginTop: 6 }}>{error}</div>}
        <div className="row gap" style={{ marginTop: 8 }}>
          <label className="link-btn" style={{ cursor: 'pointer' }}>
            {slot.image_url ? 'Replace photo' : 'Upload photo'}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFile(e.target.files?.[0])}
              disabled={busy}
              style={{ display: 'none' }}
            />
          </label>
          <button type="button" className="link-btn" onClick={onSavePlacement} disabled={busy}>Save note</button>
          {slot.image_url && (
            <button type="button" className="link-btn danger" onClick={onRemove} disabled={busy}>Remove</button>
          )}
        </div>
      </div>
    </div>
  );
}
