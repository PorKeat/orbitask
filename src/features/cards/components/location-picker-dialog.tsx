"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { Link2, Loader2, MapPin, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseGoogleMapsLocation } from "@/lib/google-maps";

type Point = { lat: number; lng: number };

const DEFAULT_CENTER: [number, number] = [11.5564, 104.9282];

export function LocationPickerDialog({
  open,
  onOpenChange,
  initialName,
  initialLatitude,
  initialLongitude,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName: string;
  initialLatitude: number | null;
  initialLongitude: number | null;
  onApply: (input: {
    name: string;
    latitude: number | null;
    longitude: number | null;
  }) => void;
}) {
  const [name, setName] = useState(initialName);
  const [point, setPoint] = useState<Point | null>(
    initialLatitude !== null && initialLongitude !== null
      ? { lat: initialLatitude, lng: initialLongitude }
      : null,
  );
  const [url, setUrl] = useState("");
  const [linkState, setLinkState] = useState<"idle" | "found" | "invalid">(
    "idle",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{
      id: string;
      name: string;
      displayName: string;
      latitude: number;
      longitude: number;
    }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setUrl("");
    setLinkState("idle");
    setSearchQuery("");
    setSearchResults([]);
    setSearching(false);
    setSearchError(null);
    setPoint(
      initialLatitude !== null && initialLongitude !== null
        ? { lat: initialLatitude, lng: initialLongitude }
        : null,
    );
  }, [open, initialName, initialLatitude, initialLongitude]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let map: LeafletMap | null = null;
    setMapError(false);

    (async () => {
      const leaflet = await import("leaflet");
      if (cancelled || !containerRef.current) return;
      const start: [number, number] =
        initialLatitude !== null && initialLongitude !== null
          ? [initialLatitude, initialLongitude]
          : DEFAULT_CENTER;
      map = leaflet.map(containerRef.current, {
        center: start,
        zoom: initialLatitude !== null && initialLongitude !== null ? 15 : 12,
        zoomControl: true,
      });
      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap contributors",
          maxZoom: 19,
        })
        .addTo(map);
      map.on("click", (event) => {
        setPoint({ lat: event.latlng.lat, lng: event.latlng.lng });
      });
      mapRef.current = map;
      setMapReady(true);
      window.setTimeout(() => map?.invalidateSize(), 100);
    })().catch(() => {
      if (!cancelled) setMapError(true);
    });

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
      setMapReady(false);
    };
  }, [open, initialLatitude, initialLongitude]);

  useEffect(() => {
    if (!open || !mapReady || !mapRef.current) return;
    let cancelled = false;

    (async () => {
      const leaflet = await import("leaflet");
      if (cancelled || !mapRef.current) return;

      if (!point) {
        markerRef.current?.remove();
        markerRef.current = null;
        return;
      }

      if (!markerRef.current) {
        const icon = leaflet.divIcon({
          className: "",
          html: '<div style="width:22px;height:22px;border-radius:9999px;background:#8b5cf6;border:3px solid #ffffff;box-shadow:0 2px 10px rgba(0,0,0,.4)"></div>',
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        const marker = leaflet
          .marker([point.lat, point.lng], { draggable: true, icon })
          .addTo(mapRef.current);
        marker.on("dragend", () => {
          const position = marker.getLatLng();
          setPoint({ lat: position.lat, lng: position.lng });
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([point.lat, point.lng]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, mapReady, point]);

  useEffect(() => {
    if (!open || !point || name.trim()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/geocode/reverse?lat=${point.lat}&lon=${point.lng}`,
        );
        if (!response.ok) return;
        const data = (await response.json()) as {
          result?: { name?: string };
        };
        if (!cancelled && data.result?.name) {
          setName((current) => (current.trim() ? current : data.result!.name!));
        }
      } catch {
        // Naming the pin is a nicety; the coordinates still work.
      }
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, point, name]);

  async function runSearch() {
    const query = searchQuery.trim();
    if (query.length < 2 || searching) return;
    setSearching(true);
    setSearchError(null);
    try {
      const response = await fetch(
        `/api/geocode/search?q=${encodeURIComponent(query)}`,
      );
      const data = (await response.json()) as {
        results?: Array<{
          id: string;
          name: string;
          displayName: string;
          latitude: number;
          longitude: number;
        }>;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Search failed.");
      }
      setSearchResults(data.results ?? []);
      if (!data.results?.length) {
        setSearchError("No places found. Try a landmark, or use the map.");
      }
    } catch (error) {
      setSearchError(
        error instanceof Error
          ? error.message
          : "Search is unavailable. Try the map.",
      );
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  function chooseSearchResult(result: {
    name: string;
    latitude: number;
    longitude: number;
  }) {
    const next = { lat: result.latitude, lng: result.longitude };
    setPoint(next);
    setName(result.name);
    setSearchResults([]);
    setSearchError(null);
    setLinkState("idle");
    mapRef.current?.setView([next.lat, next.lng], 16);
  }

  function changeUrl(value: string) {
    setUrl(value);
    const parsed = parseGoogleMapsLocation(value);
    if (parsed) {
      const next = { lat: parsed.latitude, lng: parsed.longitude };
      setPoint(next);
      setLinkState("found");
      if (!name.trim() && parsed.placeName) setName(parsed.placeName);
      mapRef.current?.setView([next.lat, next.lng], 15);
      return;
    }
    setLinkState(value.trim().length > 8 ? "invalid" : "idle");
  }

  function apply() {
    onApply({
      name: name.trim(),
      latitude: point?.lat ?? null,
      longitude: point?.lng ?? null,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Pick a location</DialogTitle>
          <DialogDescription>
            Click the map, drag the pin, or paste a full Google Maps link.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch();
            }}
          >
            <Label htmlFor="location-place-search">Search places</Label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="location-place-search"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    if (searchError) setSearchError(null);
                  }}
                  placeholder="Search a place in Cambodia…"
                  className="h-9 pl-8"
                  autoComplete="off"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="h-9 gap-1.5"
                disabled={searching || searchQuery.trim().length < 2}
              >
                {searching ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Search className="size-3.5" />
                )}
                Search
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cambodia first, then worldwide. Searches work in Khmer or English.
              Results from{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                OpenStreetMap
              </a>
              .
            </p>
            {searchResults.length > 0 && (
              <ul className="max-h-44 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border/70 bg-popover">
                {searchResults.map((result) => (
                  <li key={result.id}>
                    <button
                      type="button"
                      onClick={() => chooseSearchResult(result)}
                      className="flex w-full items-start gap-2 px-2.5 py-2 text-left transition-colors hover:bg-muted/50"
                    >
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">
                          {result.name}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted-foreground">
                          {result.displayName}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {searchError && (
              <p role="status" className="text-[11px] text-muted-foreground">
                {searchError}
              </p>
            )}
          </form>

          <div className="space-y-1.5">
            <Label htmlFor="location-map-name">Location name</Label>
            <Input
              id="location-map-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Office, client site, venue"
              maxLength={200}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="location-map-url">Google Maps link</Label>
            <Input
              id="location-map-url"
              value={url}
              onChange={(event) => changeUrl(event.target.value)}
              placeholder="Paste a Google Maps URL with coordinates"
              inputMode="url"
            />
            {linkState === "found" && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Coordinates found. Move the pin if needed.
              </p>
            )}
            {linkState === "invalid" && (
              <p className="text-[11px] text-muted-foreground">
                Could not find coordinates. Open the place in Google Maps and
                copy the full URL, or use the map pin.
              </p>
            )}
          </div>

          <div className="relative h-64 overflow-hidden rounded-lg border border-border/70 bg-muted/20">
            <div ref={containerRef} className="absolute inset-0 z-0" />
            {mapError && (
              <p className="absolute inset-x-0 bottom-3 z-10 text-center text-xs text-muted-foreground">
                The map could not load. You can still paste coordinates.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <MapPin className="size-3.5" />
            {point ? (
              <>
                <span className="rounded-md border border-border/70 bg-muted/30 px-2 py-1 font-mono tabular-nums">
                  {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
                </span>
                <span>Click the map or drag the pin to adjust.</span>
              </>
            ) : (
              <span>Click the map or paste a link to choose coordinates.</span>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={apply}
            disabled={!point && !name.trim()}
            className="gap-1.5"
          >
            <Link2 className="size-4" />
            Use location
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
