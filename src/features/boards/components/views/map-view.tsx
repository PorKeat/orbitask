"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import { MapPin } from "lucide-react";

import { UserAvatar } from "@/components/user-avatar";
import type { BoardCard, BoardList } from "@/features/boards/types";
import { priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

type LocatedCard = BoardCard & { latitude: number; longitude: number };

export function MapView({
  lists,
  onOpenCard,
}: {
  lists: BoardList[];
  onOpenCard: (cardId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<LayerGroup | null>(null);
  const openCardRef = useRef(onOpenCard);

  useEffect(() => {
    openCardRef.current = onOpenCard;
  }, [onOpenCard]);

  const cards = useMemo(
    () =>
      lists
        .flatMap((list) => list.cards)
        .filter(
          (card): card is LocatedCard =>
            typeof card.latitude === "number" &&
            typeof card.longitude === "number",
        ),
    [lists],
  );

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | null = null;

    (async () => {
      const leaflet = await import("leaflet");
      if (cancelled || !containerRef.current) return;
      map = leaflet.map(containerRef.current, {
        center: [11.5564, 104.9282],
        zoom: 12,
        zoomControl: true,
      });
      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap contributors",
          maxZoom: 19,
        })
        .addTo(map);
      markersRef.current = leaflet.layerGroup().addTo(map);
      mapRef.current = map;
      window.setTimeout(() => map?.invalidateSize(), 100);
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const leaflet = await import("leaflet");
      if (cancelled) return;
      const markers = markersRef.current;
      const map = mapRef.current;
      if (!markers || !map) return;
      markers.clearLayers();
      if (cards.length === 0) return;

      const bounds: Array<[number, number]> = [];
      for (const card of cards) {
        const point: [number, number] = [card.latitude, card.longitude];
        bounds.push(point);
        const priority = priorityMeta(card.priority);
        const marker = leaflet.circleMarker(point, {
          radius: 8,
          weight: 2,
          color: "#ffffff",
          fillColor:
            card.priority === "URGENT"
              ? "#f43f5e"
              : card.priority === "HIGH"
                ? "#f97316"
                : "#8b5cf6",
          fillOpacity: 1,
        });
        marker.bindTooltip(
          `<strong>${card.title.replace(/</g, "&lt;")}</strong><br/>${priority.label}`,
          { direction: "top" },
        );
        marker.on("click", () => openCardRef.current(card.id));
        marker.addTo(markers);
      }
      if (bounds.length === 1) {
        map.setView(bounds[0], 13);
      } else {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cards]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-transparent lg:flex-row">
      <div className="relative min-h-[320px] flex-1">
        <div ref={containerRef} className="absolute inset-0 z-0" />
        {cards.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-background/80 px-6 text-center">
            <div>
              <MapPin className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">No located cards yet</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Open a card and add a location with latitude and longitude to
                see it on the map.
              </p>
            </div>
          </div>
        )}
      </div>
      <aside className="max-h-64 w-full shrink-0 overflow-y-auto border-t border-border/70 bg-card lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l">
        <div className="border-b border-border/60 px-3 py-2.5">
          <h2 className="text-sm font-semibold">Located cards</h2>
          <p className="text-[11px] text-muted-foreground">
            {cards.length} {cards.length === 1 ? "card" : "cards"} with
            coordinates
          </p>
        </div>
        {cards.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            Add coordinates from a card’s detail panel.
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {cards.map((card) => {
              const priority = priorityMeta(card.priority);
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => onOpenCard(card.id)}
                    className="flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                  >
                    <span
                      className={cn(
                        "mt-1.5 size-1.5 shrink-0 rounded-full",
                        priority.dot,
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">
                        {card.title}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {card.locationName ?? "Pinned location"}
                      </span>
                    </span>
                    {card.members.length > 0 && (
                      <span className="flex -space-x-1">
                        {card.members.slice(0, 2).map(({ user }) => (
                          <UserAvatar
                            key={user.id}
                            name={user.name}
                            image={user.image}
                            size="xs"
                            className="ring-2 ring-card"
                          />
                        ))}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
