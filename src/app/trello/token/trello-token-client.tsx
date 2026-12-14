"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, Loader2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type TokenState =
  | { status: "working" }
  | { status: "connected" }
  | { status: "manual"; token: string }
  | { status: "error" };

export function TrelloTokenClient() {
  const [state, setState] = useState<TokenState>({ status: "working" });
  const [copied, setCopied] = useState(false);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (tokenRef.current === null) {
      const params = new URLSearchParams(
        window.location.hash.replace(/^#/, ""),
      );
      tokenRef.current = params.get("token")?.trim() ?? "";
      // Drop the token from the address bar so it does not linger in history.
      window.history.replaceState(null, "", window.location.pathname);
    }
    const token = tokenRef.current;
    if (!token) {
      setState({ status: "error" });
      return;
    }

    const opener = window.opener as Window | null;
    let fromOrbitask = false;
    try {
      fromOrbitask = Boolean(
        opener && opener.location.origin === window.location.origin,
      );
    } catch {
      // A cross-origin opener cannot be read; fall back to manual copy.
      fromOrbitask = false;
    }

    if (!fromOrbitask) {
      setState({ status: "manual", token });
      return;
    }

    opener?.postMessage(
      { type: "orbitask:trello-token", token },
      window.location.origin,
    );
    setState({ status: "connected" });
    const timer = window.setTimeout(() => window.close(), 1_200);
    return () => window.clearTimeout(timer);
  }, []);

  async function copyToken() {
    if (state.status !== "manual") return;
    try {
      await navigator.clipboard.writeText(state.token);
      setCopied(true);
    } catch {
      // The token stays selectable if the clipboard is unavailable.
    }
  }

  if (state.status === "working") {
    return (
      <div className="w-full max-w-sm text-center">
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
        <p className="mt-3 text-sm text-muted-foreground">
          Connecting Trello…
        </p>
      </div>
    );
  }

  if (state.status === "connected") {
    return (
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-xl border border-border bg-card">
          <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          Trello connected
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Orbitask now has a read-only token for this import. This window will
          close on its own.
        </p>
      </div>
    );
  }

  if (state.status === "manual") {
    return (
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-xl border border-border bg-card">
          <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          Trello approved
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Copy this read-only token, paste it in the Orbitask import dialog,
          then close this window.
        </p>
        <div className="mt-4 flex items-center gap-2">
          <Input
            readOnly
            value={state.token}
            aria-label="Trello token"
            className="h-9 font-mono text-xs"
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button
            type="button"
            variant="secondary"
            className="h-9 shrink-0 gap-1.5"
            onClick={copyToken}
          >
            <Copy className="size-3.5" />
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-xl border border-border bg-card">
        <XCircle className="size-5 text-destructive" />
      </span>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">
        No token returned
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Close this window, then choose Connect Trello again in the import
        dialog.
      </p>
    </div>
  );
}
