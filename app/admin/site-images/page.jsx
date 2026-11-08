import React from 'react';
import { SITE_DATA } from '../../../src/data';
import { createClient } from '../../../utils/supabase/server';
import { SITE_IMAGE_SLOTS } from '../../../lib/siteImageSlots';
import SiteImagesClient from './SiteImagesClient';

export const dynamic = 'force-dynamic';

// Default photo shown on the site for each slot when none is uploaded.
const FALLBACKS = { about_story: SITE_DATA.IMG.archE };

export default async function SiteImagesPage() {
  const supabase = createClient();
  const { data: rows, error } = await supabase
    .from('site_images')
    .select('key, image_url, image_storage_path, placement');
  const byKey = {};
  if (Array.isArray(rows)) for (const r of rows) byKey[r.key] = r;

  const slots = SITE_IMAGE_SLOTS.map((s) => ({
    key: s.key,
    name: s.name,
    fallback: FALLBACKS[s.key] || null,
    placement: byKey[s.key]?.placement ?? s.defaultPlacement,
    image_url: byKey[s.key]?.image_url || null,
    image_storage_path: byKey[s.key]?.image_storage_path || null,
  }));

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div className="crumb">— ADMIN / IMAGE EDITING</div>
        <h1 className="hd-2">Image editing</h1>
        <p className="body-md" style={{ color: 'var(--ink-3)', marginTop: 8 }}>
          Photos on the site that can be changed here. Upload a photo to replace the default,
          and write a note about where it appears. Remove it to fall back to the default.
        </p>
        {error && (
          <p className="body-md" style={{ color: 'var(--ink-3)', marginTop: 8 }}>
            Photos could not be loaded. Run <span className="mono">supabase/site_images.sql</span> in
            Supabase to create the table.
          </p>
        )}
      </header>

      <SiteImagesClient initial={slots} />
    </div>
  );
}
