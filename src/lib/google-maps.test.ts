import { describe, expect, it } from "vitest";

import { parseGoogleMapsLocation } from "@/lib/google-maps";

describe("parseGoogleMapsLocation", () => {
  it("parses the @ coordinate form and place name", () => {
    expect(
      parseGoogleMapsLocation(
        "https://www.google.com/maps/place/Phnom+Penh/@11.5564,104.9282,13z",
      ),
    ).toEqual({
      latitude: 11.5564,
      longitude: 104.9282,
      placeName: "Phnom Penh",
    });
  });

  it("parses q and ll query parameters", () => {
    expect(
      parseGoogleMapsLocation("https://maps.google.com/?q=11.5564,104.9282"),
    ).toMatchObject({ latitude: 11.5564, longitude: 104.9282 });
    expect(
      parseGoogleMapsLocation(
        "https://www.google.com/maps?ll=-33.8688,151.2093&z=12",
      ),
    ).toMatchObject({ latitude: -33.8688, longitude: 151.2093 });
  });

  it("parses encoded place-data coordinates", () => {
    expect(
      parseGoogleMapsLocation(
        "https://www.google.com/maps/place/Test/data=!4m2!3d1.2345!4d6.789",
      ),
    ).toMatchObject({ latitude: 1.2345, longitude: 6.789 });
  });

  it("accepts plain coordinates", () => {
    expect(parseGoogleMapsLocation("48.8566, 2.3522")).toMatchObject({
      latitude: 48.8566,
      longitude: 2.3522,
    });
  });

  it("rejects out-of-range and short-link values", () => {
    expect(parseGoogleMapsLocation("https://maps.app.goo.gl/abc123")).toBeNull();
    expect(parseGoogleMapsLocation("95,200")).toBeNull();
    expect(parseGoogleMapsLocation("not a location")).toBeNull();
  });
});
