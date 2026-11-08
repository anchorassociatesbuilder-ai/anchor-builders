'use client';
import React, { useState, useTransition, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient as createSupabaseClient } from '../../../utils/supabase/client';
import { convertToWebp, isImageFile, MAX_UPLOAD_BYTES } from '../../../utils/image';
import { createClientRow, updateClientRow, deleteClientRow, updateClientLogo, deleteClientLogo, reorderClients } from './actions';

const SECTORS = ['Government', 'Retainer', 'Private'];
const LOGO_BUCKET = 'project-images';
// Clients per row on the public Clients page (desktop). Narrower screens show fewer.
const PER_ROW = 8;

function emptyForm() {
  return {
    name: '',
    full_name: '',
    sector: 'Private',
    since: '',
    testimonial_quote: '',
    testimonial_who: '',
  };
}

export default function ClientsAdminClient({ initial }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState(emptyForm());
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [list, setList] = useState(initial);
  useEffect(() => { setList(initial); }, [initial]);

  const [logoState, setLogoState] = useState({ url: null, storagePath: null });
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState('');
  const logoFileRef = useRef(null);
  const supabase = createSupabaseClient();

  function startEdit(c) {
    setEditingId(c.id);
    setShowAdd(false);
    setError('');
    setLogoError('');
    setLogoState({ url: c.logo_url || null, storagePath: c.logo_storage_path || null });
    setDraft({
      name: c.name || '',
      full_name: c.full_name || '',
      sector: c.sector || 'Private',
      since: c.since ?? '',
      testimonial_quote: c.testimonial_quote || '',
      testimonial_who: c.testimonial_who || '',
    });
  }

  function startAdd() {
    setEditingId(null);
    setShowAdd(true);
    setError('');
    setLogoError('');
    setLogoState({ url: null, storagePath: null });
    setDraft(emptyForm());
  }

  function cancel() {
    setEditingId(null);
    setShowAdd(false);
    setError('');
    setLogoError('');
    setLogoState({ url: null, storagePath: null });
    setDraft(emptyForm());
  }

  function submit(action, fd) {
    setError('');
    setFlash('');
    startTransition(async () => {
      const res = await action(fd);
      if (res?.error) { setError(res.error); return; }
      cancel();
      setFlash('Saved.');
      router.refresh();
    });
  }

  function build(extra = {}) {
    const fd = new FormData();
    fd.set('name', draft.name);
    fd.set('full_name', draft.full_name || '');
    fd.set('sector', draft.sector || '');
    if (draft.since !== '' && draft.since !== null) fd.set('since', String(draft.since));
    fd.set('testimonial_quote', draft.testimonial_quote || '');
    fd.set('testimonial_who', draft.testimonial_who || '');
    Object.entries(extra).forEach(([k, v]) => fd.set(k, v));
    return fd;
  }

  function onAddSubmit(e) {
    e.preventDefault();
    if (!draft.name.trim()) return setError('Name is required.');
    submit(createClientRow, build());
  }

  function onEditSubmit(e) {
    e.preventDefault();
    if (!draft.name.trim()) return setError('Name is required.');
    submit(updateClientRow, build({ id: editingId }));
  }

  function onDelete(c) {
    const sure = confirm(`Remove "${c.name}" from the clients roster?\n\nIt disappears from the public site and its logo file is deleted. Its projects are not deleted.`);
    if (!sure) return;
    const fd = new FormData();
    fd.set('id', c.id);
    submit(deleteClientRow, fd);
  }

  async function handleLogoFile(file) {
    if (!file || !editingId) return;
    setLogoUploading(true);
    setLogoError('');
    try {
      if (!isImageFile(file)) throw new Error('Not an image file.');
      if (file.size > MAX_UPLOAD_BYTES) throw new Error('File too large (max 50 MB).');

      const blob = await convertToWebp(file);
      const path = `clients/${editingId}/logo.webp`;

      const { error: upErr } = await supabase.storage
        .from(LOGO_BUCKET)
        .upload(path, blob, { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from(LOGO_BUCKET).getPublicUrl(path);
      const publicUrl = pub?.publicUrl;
      if (!publicUrl) throw new Error('No public URL returned.');

      const fd = new FormData();
      fd.set('id', editingId);
      fd.set('logo_url', publicUrl);
      fd.set('logo_storage_path', path);
      const res = await updateClientLogo(fd);
      if (res?.error) throw new Error(res.error);

      setLogoState({ url: publicUrl, storagePath: path });
      router.refresh();
    } catch (err) {
      setLogoError(err?.message || 'Upload failed.');
    }
    setLogoUploading(false);
    if (logoFileRef.current) logoFileRef.current.value = '';
  }

  function onLogoFilePicked(e) {
    const file = e.target.files?.[0];
    if (file) handleLogoFile(file);
  }

  function onLogoDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleLogoFile(file);
  }

  async function onDeleteLogo() {
    if (!editingId) return;
    const sure = confirm('Remove this logo?');
    if (!sure) return;
    setLogoUploading(true);
    setLogoError('');
    try {
      if (logoState.storagePath) {
        await supabase.storage.from(LOGO_BUCKET).remove([logoState.storagePath]);
      }
      const fd = new FormData();
      fd.set('id', editingId);
      const res = await deleteClientLogo(fd);
      if (res?.error) throw new Error(res.error);
      setLogoState({ url: null, storagePath: null });
      router.refresh();
    } catch (err) {
      setLogoError(err?.message || 'Could not remove logo.');
    }
    setLogoUploading(false);
  }

  const isEditing = (id) => editingId === id;

  // Move the client at index `from` to index `to`; everyone in between shifts by one.
  function moveClient(from, to) {
    const target = Math.max(0, Math.min(list.length - 1, to));
    if (from === target || from < 0 || from >= list.length) return;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(target, 0, item);
    setList(next);
    setError('');
    setFlash('');
    startTransition(async () => {
      const res = await reorderClients(next.map((c) => c.id));
      if (res?.error) { setError(res.error); setList(initial); return; }
      setFlash('Order saved.');
      router.refresh();
    });
  }

  return (
    <div className="admin-card-wrap">
      {flash && <div className="form-flash">{flash}</div>}

      <div className="admin-toolbar">
        <button className="btn btn-primary" onClick={startAdd} disabled={pending}>
          <span>{showAdd ? 'Adding…' : 'New client'}</span>
        </button>
      </div>

      {showAdd && (
        <form className="admin-form" onSubmit={onAddSubmit}>
          <ClientFields draft={draft} setDraft={setDraft} disabled={pending} />
          {error && <div className="form-error">{error}</div>}
          <div className="admin-form-actions">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              <span>{pending ? 'Saving…' : 'Create'}</span>
            </button>
            <button type="button" className="btn btn-ghost" onClick={cancel} disabled={pending}>
              <span>Cancel</span>
            </button>
          </div>
          <p className="field-hint mono" style={{ marginTop: 12 }}>Logo can be added after creating the client.</p>
        </form>
      )}

      <p className="field-hint mono" style={{ margin: '4px 0 12px' }}>
        The public Clients page shows {PER_ROW} clients per row on desktop: positions 1 to {PER_ROW} are the
        first row, {PER_ROW + 1} to {PER_ROW * 2} the second row, and so on (rows are shorter on tablets and phones).
        Use the arrows, or type a position number, to reorder. Everything in between shifts to make room.
      </p>
      {!showAdd && !editingId && error && <div className="form-error">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 150 }}>Position</th>
              <th>Client</th>
              <th>Sector</th>
              <th style={{ width: 70 }}>Since</th>
              <th style={{ width: 180 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr><td colSpan={5} className="admin-empty">No clients yet.</td></tr>
            )}
            {list.map((c, idx) => (
              <React.Fragment key={c.id}>
              {idx % PER_ROW === 0 && (
                <tr className="row-marker">
                  <td colSpan={5} className="mono small muted" style={{ background: 'var(--bg-2)' }}>
                    ROW {idx / PER_ROW + 1} · positions {idx + 1} to {Math.min(idx + PER_ROW, list.length)}
                  </td>
                </tr>
              )}
              {isEditing(c.id) ? (
                <tr className="editing">
                  <td colSpan={5}>
                    <form className="admin-form inline" onSubmit={onEditSubmit}>
                      <ClientFields draft={draft} setDraft={setDraft} disabled={pending} />
                      {error && <div className="form-error">{error}</div>}
                      <div className="admin-form-actions">
                        <button type="submit" className="btn btn-primary" disabled={pending}>
                          <span>{pending ? 'Saving…' : 'Save'}</span>
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={cancel} disabled={pending}>
                          <span>Cancel</span>
                        </button>
                      </div>

                      {/* Logo — saves independently of the form */}
                      <div className="client-logo-section">
                        <span className="logo-section-label">Client Logo</span>
                        {logoError && <div className="form-error" style={{ marginBottom: 8 }}>{logoError}</div>}
                        {logoState.url ? (
                          <div className="client-logo-preview">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={logoState.url} alt="Current logo" />
                            <div className="logo-preview-actions">
                              <label className="link-btn" style={{ cursor: 'pointer' }}>
                                {logoUploading ? 'Uploading…' : 'Replace'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  ref={logoFileRef}
                                  onChange={onLogoFilePicked}
                                  disabled={logoUploading}
                                  style={{ display: 'none' }}
                                />
                              </label>
                              <button type="button" className="link-btn danger" onClick={onDeleteLogo} disabled={logoUploading}>
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label
                            className="logo-upload-area"
                            onDrop={onLogoDrop}
                            onDragOver={(e) => e.preventDefault()}
                          >
                            <span>{logoUploading ? 'Uploading…' : 'Click or drag a logo here'}</span>
                            <span className="mono small muted" style={{ marginTop: 4 }}>PNG, SVG, WebP · Max 50 MB · Converted to WebP</span>
                            <input
                              type="file"
                              accept="image/*"
                              ref={logoFileRef}
                              onChange={onLogoFilePicked}
                              disabled={logoUploading}
                              style={{ display: 'none' }}
                            />
                          </label>
                        )}
                      </div>
                    </form>
                  </td>
                </tr>
              ) : (
                <tr>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <PositionInput
                        value={idx + 1}
                        max={list.length}
                        disabled={pending}
                        onCommit={(n) => moveClient(idx, n - 1)}
                      />
                      <button type="button" className="link-btn" title="Move up" aria-label={`Move ${c.name} up`}
                        onClick={() => moveClient(idx, idx - 1)} disabled={pending || idx === 0}>↑</button>
                      <button type="button" className="link-btn" title="Move down" aria-label={`Move ${c.name} down`}
                        onClick={() => moveClient(idx, idx + 1)} disabled={pending || idx === list.length - 1}>↓</button>
                    </div>
                  </td>
                  <td>
                    {c.logo_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={c.logo_url} alt="" className="logo-thumb-sm" />
                    )}
                    <div className="strong">{c.name}</div>
                    {c.full_name && <div className="muted small">{c.full_name}</div>}
                    {c.testimonial_quote && <div className="muted small">"{c.testimonial_quote}"{c.testimonial_who ? ` — ${c.testimonial_who}` : ''}</div>}
                  </td>
                  <td>{c.sector || <em className="muted">—</em>}</td>
                  <td className="mono small">{c.since ?? '—'}</td>
                  <td>
                    <button className="link-btn" onClick={() => startEdit(c)} disabled={pending}>Edit</button>
                    <button className="link-btn danger" onClick={() => onDelete(c)} disabled={pending}>Delete</button>
                  </td>
                </tr>
              )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ClientFields({ draft, setDraft, disabled }) {
  return (
    <div className="admin-fields">
      <div className="field">
        <label>Short name</label>
        <input
          type="text"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          disabled={disabled}
          required
        />
      </div>
      <div className="field">
        <label>Full name</label>
        <input
          type="text"
          value={draft.full_name}
          onChange={(e) => setDraft({ ...draft, full_name: e.target.value })}
          disabled={disabled}
        />
      </div>
      <div className="field">
        <label>Sector</label>
        <select
          value={draft.sector}
          onChange={(e) => setDraft({ ...draft, sector: e.target.value })}
          disabled={disabled}
        >
          {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div className="field">
        <label>Partner since (year)</label>
        <input
          type="number"
          value={draft.since}
          onChange={(e) => setDraft({ ...draft, since: e.target.value === '' ? '' : Number(e.target.value) })}
          disabled={disabled}
        />
      </div>
      <div className="field full">
        <label>Testimonial quote</label>
        <textarea
          rows={2}
          value={draft.testimonial_quote}
          onChange={(e) => setDraft({ ...draft, testimonial_quote: e.target.value })}
          disabled={disabled}
        />
      </div>
      <div className="field full">
        <label>Testimonial author</label>
        <input
          type="text"
          value={draft.testimonial_who}
          onChange={(e) => setDraft({ ...draft, testimonial_who: e.target.value })}
          placeholder="e.g. Project Director, PARC"
          disabled={disabled}
        />
      </div>
    </div>
  );
}

// Number box: type a position and press Enter or leave the box to move the client there.
function PositionInput({ value, max, disabled, onCommit }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);

  function commit() {
    const n = Math.round(Number(text));
    if (!Number.isFinite(n) || n < 1) { setText(String(value)); return; }
    const clamped = Math.min(max, n);
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  }

  return (
    <input
      type="number"
      min={1}
      max={max}
      value={text}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
      aria-label="Position"
      style={{ width: 64, padding: '6px 8px' }}
    />
  );
}
