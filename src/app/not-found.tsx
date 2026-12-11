import Link from "next/link";
import { Ghost } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 text-center">
      <Ghost className="size-8 text-muted-foreground" />
      <p className="mt-4 text-xs font-medium text-muted-foreground">
        404
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">
        This page does not exist
      </h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        The board may have been deleted, or the link is incorrect.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Back to home</Link>
      </Button>
    </main>
  );
}
