// Product photos in Supabase Storage live at product-images/products/<file>.
// A small copy for the shop grid lives at product-images/thumbs/<file>.
const MARKER = "/storage/v1/object/public/product-images/products/";

/** Thumbnail URL for a Supabase product photo; other URLs are returned unchanged. */
export function thumbUrl(url) {
  if (typeof url !== "string" || !url.includes(MARKER)) return url;
  return url.replace(MARKER, "/storage/v1/object/public/product-images/thumbs/");
}

/** Storage path ("products/<file>") of a Supabase product photo, or null. */
export function productPhotoPath(url) {
  if (typeof url !== "string") return null;
  const i = url.indexOf(MARKER);
  if (i < 0) return null;
  return `products/${decodeURIComponent(url.slice(i + MARKER.length).split("?")[0])}`;
}
