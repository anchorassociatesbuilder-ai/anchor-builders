# Anchor Builders, running notes

Client: Anchor Associates & Builders. Hosting: Vercel Hobby (team `anchorassociatesbuilder-9866`) + Supabase Free. Client cannot pay for upgrades, so the site must stay within free tier limits.

## Current state (2026-10-19)
- Live domain: www.anchorassociatesandbuilders.com (anchor-builders.vercel.app is a stale copy).
- Brand colors: Navy #13273F and White (chosen Oct 2026).
- Clients shown on the site now come only from the admin list.
- Vercel Image Optimization hit 100% of its free 5,000 transformations/month quota again (2026-10-19). This is a repeat of the early-October 2026 incident (see below), meaning the earlier fix reduced but did not eliminate transformation usage.

## Image quota history
- Early Oct 2026: ran out of the 5,000/month image transformation quota; Supabase cached egress also hit 10.3 of 5 GB because Vercel fetched raw camera originals.
- Fix applied 2026-10-03: `next.config.mjs` images config trimmed to AVIF-only format, 3 device widths (640/1200/1920) + 2 thumbnail widths (256/384), 1-year cache TTL; added `app/ImageFallback.jsx`; shrank 192 storage photos via `scripts/shrink-storage-images.mjs` (backups in `_image-backups/storage-originals`, restore with `--restore`).
- 2026-10-19: quota hit 100% again. Open question: more photos added since the Oct 3 fix, or transformation count is inherently too high for Hobby tier at current traffic/photo volume. Options discussed with client: switch `next/image` to `unoptimized: true` for storage images (serves as-is, no transformation cost, images already pre-sized/WebP from admin uploader), reduce width/format variants further, or accept paying for Vercel Pro if traffic genuinely requires it.

## Notes for future sessions
- Always check quota impact before adding image widths/formats or raising Supabase storage traffic.
- Supabase Fair Use policy applies from 2026-11-02.

## Latest (2026-11-08)
- About page: "What sets Anchor apart" last card centered (balancedSpanClass, same as Home); headline now "Grounded in trust since day one."; Leadership and Milestones sections removed; Our Story photo now comes from admin.
- New admin page Image editing (/admin/site-images, nav "Image editing"). Photo slots are listed in lib/siteImageSlots.js; add a slot there plus a getSiteImages()[key] read on the page to make another photo editable. Table: supabase/site_images.sql (RUN IN SUPABASE). Each slot has an upload/replace/remove and a free-text "where it appears" note.
- Clients admin: position numbers with up/down arrows and a typeable number; moving one shifts the rest. Saves the full order via reorderClients. Shows "row" markers every 8 (the public logo wall is 8 per row on desktop; PER_ROW in ClientsAdminClient.jsx). Needs supabase/clients-sort-order.sql (RUN IN SUPABASE). Until it runs, the site keeps the old order and saving order shows an error. Clients with no position follow src/data.js order then name; new clients are added at the end.
- Address changed to "Office 24, First Floor, Mall 9, G9 Markaz, Islamabad." in footer, contact page and Organization JSON-LD on Home.
- Vice Chancellor quote block removed from Home only (kept in data.js and the PARC clients row on purpose).
- Supabase SQL (site_images, clients sort_order) has been run and verified.
- Removed the public Sign in link from the nav (src/components.jsx NavAuth returns null when signed out). /login still works by typing it; /admin sends signed-out visitors to /login. Signed-in admins still see Admin panel and Log out.
- Open: Google may still show the old address from client pages or a Business Profile. See reply to client about Google Business Profile and structured data.

## Earlier
- Fixed unreadable body text in navy page headers (service detail description was dark ink on navy). Added a .page-header.dark rule in src/styles.css so body-lg, body-md and lede are cream. Other dark sections and headers checked, all already fine.

## Deploy check (2026-12-09)
- Pushes to main as GitHub account mrayyan6 (push access, main unprotected) are expected to auto-deploy on Vercel. Tested with a notes-only commit.

## Image framing (2026-12-09)
- Images were cropped (object-fit: cover) and zoomed on hover/tap. Now `.img-box-img` uses object-fit: contain (whole photo visible, letterboxed on --bg-2), hover/tap scale removed from .img-box, .proj-card, .hover-img, and the hero Ken Burns zoom is off (hero frames still use cover so the full-bleed hero has no bars). next.config.mjs and image optimization untouched.

## Projects filter counts removed (2026-12-10)
- Client asked for no numbers on the Projects filter pills. Removed the count badges and the counts memo from app/projects/ProjectsExplorer.jsx. `.count` CSS left in place (unused there).
- Open: image framing (contain + navy bars) judged "average" by the client. Options sent to user, waiting on a pick. Empty categories (e.g. Pre-Construction, 0 projects) still show as pills; ask if they should be hidden.

### Image framing options (proposed 2026-12-10, awaiting client/user pick)
Problem: current cards are a fixed 4:3 box with object-fit: contain on navy (#13273F). Full photo shows, but portrait gets side bars and landscape gets top/bottom bars, so it looks like a small picture in a frame. Goal: whole image, no zoom, no card width/container issues for portrait or landscape.
1. Blurred backdrop (recommended): same photo behind the sharp one, scaled up and blurred, so bars blend into the photo. Uniform grid, one extra image layer plus one CSS rule, works for any orientation. Apply to project cards, service cards, and project detail galleries.
2. Masonry with natural heights: fixed column width, variable height, no bars or crop. Ragged grid, clashes with the 3-column balancedSpanClass logic. Better for galleries than the project list.
3. Justified rows (fixed height, natural width): no bars, but card widths vary and the title/category text under cards gets awkward.
4. Mounted-print frame: keep navy, add padding and thin inner border. Smallest change, least impressive.
- Also pending: whether to hide empty categories (e.g. Pre-Construction & Design Services, 0 projects) from the filter pills.

## Blurred backdrop (2026-12-12, local only, not pushed)
- Pushed 7c1dbd1 (numbers removed from Projects filter pills). Then built option 1: app/ImgBackdrop.jsx renders a blurred cover copy (.img-box-bg in src/styles.css) behind the sharp contain image. Same src and sizes as the sharp image so it hits the same optimized URL (no extra transformation quota). Applied in ImgBox, ProjectsExplorer, HomeFeatured, clients/[id], category page, ExploreMore, ServiceProjects, ProjectGallery main image. Thumbnails left as-is.
- Waiting on user to check localhost:3000 and approve before commit/push.
- Tweaks (2026-12-12): blur lightened to blur(8px) brightness(.9). Hero frames now object-fit: contain over a blurred cover copy (.hero-frame-bg) so the whole photo shows. Al-Karam hero slide (008-img-0710.jpg) is portrait 1500x2000, so it shows narrow in the landscape hero; suggest swapping it in /admin/hero. Service 7 (agri) cover loads fine from Supabase and the optimizer, earlier miss looked like slow first load on the dev server.
