/**
 * Resolve the Socket.IO endpoint for the browser.
 *
 * In production the realtime service is exposed by the same Traefik ingress
 * under `/realtime/socket.io`, so the image does not need a build-time URL.
 * Local development can still set NEXT_PUBLIC_REALTIME_URL to point at the
 * standalone realtime service on port 3001.
 */
export function realtimeConnection() {
  const explicitUrl = process.env.NEXT_PUBLIC_REALTIME_URL?.trim();
  if (explicitUrl) {
    return { url: explicitUrl, path: "/socket.io" };
  }
  if (typeof window === "undefined") return null;
  return { url: window.location.origin, path: "/realtime/socket.io" };
}
