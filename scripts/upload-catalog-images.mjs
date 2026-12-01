/**
 * Upload the admin catalog images to Supabase Storage (bucket: catalog-images, public read).
 *
 * Why: the catalog page reads images from NEXT_PUBLIC_CATALOG_IMAGE_BASE (default "/catalog").
 * Two hosting options:
 *   A) Git: commit public/catalog/ (65 MB) — works with the default base, no env change.
 *   B) Supabase Storage (this script): keeps the repo light. After uploading, set
 *      NEXT_PUBLIC_CATALOG_IMAGE_BASE=<printed URL> in Vercel and redeploy.
 *
 * Usage:
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/upload-catalog-images.mjs [sourceDir]
 * sourceDir defaults to public/catalog (expects large/, thumb/, people/ subfolders).
 */
import { createClient } from '@supabase/supabase-js'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.')
  process.exit(1)
}

const BUCKET = 'catalog-images'
const sourceDir = process.argv[2] || 'public/catalog'
const supabase = createClient(url, key)

const { data: buckets } = await supabase.storage.listBuckets()
if (!buckets?.some(b => b.name === BUCKET)) {
  const { error } = await supabase.storage.createBucket(BUCKET, { public: true })
  if (error) { console.error('Bucket create failed:', error.message); process.exit(1) }
  console.log(`Created public bucket "${BUCKET}"`)
}

let done = 0, failed = 0
for (const sub of ['large', 'thumb', 'people']) {
  let files
  try { files = await readdir(join(sourceDir, sub)) } catch { continue }
  for (const file of files) {
    const body = await readFile(join(sourceDir, sub, file))
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(`${sub}/${file}`, body, { contentType: 'image/webp', upsert: true })
    if (error) { failed++; console.error(`FAIL ${sub}/${file}: ${error.message}`) }
    else { done++; if (done % 100 === 0) console.log(`...${done} uploaded`) }
  }
}

console.log(`Done: ${done} uploaded, ${failed} failed.`)
console.log(`Set in Vercel: NEXT_PUBLIC_CATALOG_IMAGE_BASE=${url}/storage/v1/object/public/${BUCKET}`)
