import "server-only";

export type GeocodeResult = {
  id: string;
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
  countryCode: string | null;
  type: string | null;
};

type NominatimResult = {
  place_id?: number | string;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  address?: { country_code?: string };
  namedetails?: Record<string, string>;
};

const USER_AGENT =
  "Orbitask/1.0 (location picker; https://github.com/PorKeat/orbitask)";

let lastNominatimRequest = 0;
let nominatimQueue: Promise<void> = Promise.resolve();

function respectNominatimPolicy() {
  const run = nominatimQueue.then(async () => {
    const wait = Math.max(0, 1_000 - (Date.now() - lastNominatimRequest));
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastNominatimRequest = Date.now();
  });
  nominatimQueue = run.catch(() => undefined);
  return run;
}

function normalize(result: NominatimResult): GeocodeResult | null {
  const latitude = Number(result.lat);
  const longitude = Number(result.lon);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  const displayName = result.display_name?.trim();
  if (!displayName) return null;
  return {
    id: String(result.place_id ?? `${latitude},${longitude}`),
    name:
      result.namedetails?.["name:en"]?.trim() ||
      result.namedetails?.name?.trim() ||
      result.name?.trim() ||
      displayName.split(",")[0]?.trim() ||
      displayName,
    displayName,
    latitude,
    longitude,
    countryCode: result.address?.country_code?.toUpperCase() ?? null,
    type: result.type ?? null,
  };
}

async function nominatim(
  path: string,
  params: Record<string, string>,
): Promise<unknown> {
  await respectNominatimPolicy();
  const url = new URL(`https://nominatim.openstreetmap.org/${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "en,km",
      "User-Agent": USER_AGENT,
      ...(process.env.AUTH_URL ? { Referer: process.env.AUTH_URL } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new Error(`Geocoder returned ${response.status}.`);
  }
  return response.json();
}

export async function searchPlaces(
  query: string,
  countryCode: string | null = "kh",
): Promise<GeocodeResult[]> {
  const search = async (countrycodes?: string) => {
    const payload = (await nominatim("search", {
      format: "jsonv2",
      q: query,
      limit: "6",
      addressdetails: "1",
      namedetails: "1",
      "accept-language": "en,km",
      ...(countrycodes ? { countrycodes } : {}),
    })) as NominatimResult[];
    return (Array.isArray(payload) ? payload : [])
      .map(normalize)
      .filter((result): result is GeocodeResult => Boolean(result));
  };

  // Cambodia first, then a worldwide retry so landmarks outside the country
  // still work without a separate toggle.
  const local = countryCode ? await search(countryCode) : await search();
  if (local.length > 0 || countryCode === null) return local;
  return search();
}

export async function reversePlace(
  latitude: number,
  longitude: number,
): Promise<GeocodeResult | null> {
  const payload = (await nominatim("reverse", {
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "18",
    addressdetails: "1",
    namedetails: "1",
    "accept-language": "en,km",
  })) as NominatimResult;
  return normalize(payload);
}
