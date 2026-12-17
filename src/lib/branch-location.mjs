/** @param {unknown} latitude @param {unknown} longitude */
export function hasCoordinates(latitude, longitude) {
  return typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

/** Great-circle distance in km, not road/travel distance.
 * @param {number} lat1 @param {number} lon1 @param {number} lat2 @param {number} lon2
 */
export function distanceKm(lat1, lon1, lat2, lon2) {
  if (!hasCoordinates(lat1, lon1) || !hasCoordinates(lat2, lon2)) return null;
  const radians = (/** @type {number} */ degrees) => degrees * Math.PI / 180;
  const a = Math.sin(radians(lat2 - lat1) / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

/** @param {unknown} value */
export function isGoogleMapsUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    return url.hostname === 'maps.app.goo.gl' || url.hostname === 'maps.google.com'
      || (['google.com', 'www.google.com', 'google.co.th', 'www.google.co.th', 'goo.gl'].includes(url.hostname)
        && /^\/maps(?:\/|$)/.test(url.pathname));
  } catch { return false; }
}

/** @param {{ latitude?: number|null, longitude?: number|null, googleMapsUrl?: string|null }} branch */
export function branchMapUrl(branch) {
  if (isGoogleMapsUrl(branch.googleMapsUrl)) return branch.googleMapsUrl;
  if (hasCoordinates(branch.latitude, branch.longitude)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${branch.latitude},${branch.longitude}`)}`;
  }
  return null;
}
