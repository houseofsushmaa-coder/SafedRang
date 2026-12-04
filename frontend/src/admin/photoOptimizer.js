// One-off: make existing product photos fast to load.
// For every product photo stored in Supabase (product-images/products/…):
//   1. keep a backup of the original at originals/<file> (skipped if one exists),
//   2. replace it with a 1600px JPEG at the same address (URLs don't change),
//   3. create the 640px shop-grid thumbnail at thumbs/<file>.
// Photos hosted elsewhere (the old Hostinger site) are left alone.
import { supabase } from "../lib/supabase";
import { compressImage, FULL_PHOTO, THUMB_PHOTO } from "../utils/imageOptimizer";
import { productPhotoPath } from "../utils/imageUrls";

const BUCKET = "product-images";
const ALREADY_SMALL = 350 * 1024;

export async function listProductPhotos() {
  const { data, error } = await supabase.from("products").select("id, image_url, images").limit(2000);
  if (error) throw error;
  const urls = new Set();
  (data || []).forEach((p) => {
    [p.image_url, ...(Array.isArray(p.images) ? p.images : [])].forEach((u) => {
      if (productPhotoPath(u)) urls.add(u.split("?")[0]);
    });
  });
  return [...urls];
}

const publicUrl = (path) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

async function exists(path) {
  try {
    const res = await fetch(`${publicUrl(path)}?check=${Date.now()}`, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

async function optimiseOne(url) {
  const path = productPhotoPath(url);
  const file = path.slice("products/".length);
  const res = await fetch(`${url}?v=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return { status: "missing", before: 0, after: 0 };
  const original = await res.blob();
  const hasThumb = await exists(`thumbs/${file}`);
  if (original.size <= ALREADY_SMALL && hasThumb) return { status: "skipped", before: original.size, after: original.size };

  let after = original.size;
  let base = original;
  if (original.size > ALREADY_SMALL) {
    const full = await compressImage(original, FULL_PHOTO);
    if (full && full.size < original.size * 0.9) {
      // Back up first; never overwrite without a copy of the original.
      if (!(await exists(`originals/${file}`))) {
        const { error: copyError } = await supabase.storage.from(BUCKET).copy(path, `originals/${file}`);
        if (copyError && !/exists|duplicate/i.test(copyError.message)) {
          throw new Error(`Backup failed for ${file}: ${copyError.message}`);
        }
      }
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, full, { upsert: true, contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw new Error(`Upload failed for ${file}: ${error.message}`);
      after = full.size;
      base = full;
    }
  }
  if (!hasThumb) {
    const thumb = await compressImage(base, THUMB_PHOTO);
    if (thumb) {
      await supabase.storage
        .from(BUCKET)
        .upload(`thumbs/${file}`, thumb, { upsert: true, contentType: "image/jpeg", cacheControl: "31536000" });
    }
  }
  return { status: "optimised", before: original.size, after };
}

/** Runs through every photo, 3 at a time. onProgress({ done, total, saved, errors, last }) */
export async function optimiseAllPhotos(onProgress) {
  const urls = await listProductPhotos();
  const total = urls.length;
  let done = 0;
  let saved = 0;
  let optimised = 0;
  const errors = [];
  let next = 0;

  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      try {
        const r = await optimiseOne(url);
        saved += Math.max(0, r.before - r.after);
        if (r.status === "optimised") optimised++;
      } catch (err) {
        errors.push(err.message);
        // Storage permission problems affect every photo — stop instead of failing 300 times.
        if (/backup failed|policy|permission|unauthori[sz]ed|row-level/i.test(err.message) && errors.length >= 3) {
          next = urls.length;
        }
      }
      done++;
      onProgress?.({ done, total, saved, optimised, errors: [...errors] });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { total, done, saved, optimised, errors };
}
