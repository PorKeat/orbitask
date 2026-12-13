export type ParsedGoogleMapsLocation = {
  latitude: number;
  longitude: number;
  placeName?: string;
};

function valid(latitude: number, longitude: number) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function make(
  latitude: number,
  longitude: number,
  placeName?: string,
): ParsedGoogleMapsLocation | null {
  if (!valid(latitude, longitude)) return null;
  return { latitude, longitude, ...(placeName ? { placeName } : {}) };
}

/**
 * Parse coordinates from the common Google Maps URL shapes without making a
 * network request. Short maps.app.goo.gl links are intentionally not resolved.
 */
export function parseGoogleMapsLocation(
  input: string,
): ParsedGoogleMapsLocation | null {
  const value = input.trim();
  if (!value) return null;

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Keep the raw value if it contains malformed escape sequences.
  }

  const placeMatch = decoded.match(/\/place\/([^/@?]+)/);
  const placeName = placeMatch?.[1]
    ?.replaceAll("+", " ")
    .trim()
    .slice(0, 200);

  for (const pattern of [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ]) {
    const match = decoded.match(pattern);
    if (match) {
      return make(
        Number(match[1]),
        Number(match[2]),
        placeName,
      );
    }
  }

  const plain = decoded.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (plain) {
    return make(Number(plain[1]), Number(plain[2]), placeName);
  }

  return null;
}
