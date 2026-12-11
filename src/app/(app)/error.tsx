"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <AlertTriangle className="size-8 text-destructive" />
      <h1 className="mt-4 text-xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        {error.message || "The page could not be loaded. Please try again."}
      </p>
      <div className="mt-6 flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" onClick={() => router.push("/")}>
          Go home
        </Button>
      </div>
    </div>
  );
}
