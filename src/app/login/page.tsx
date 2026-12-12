import { redirect } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";

import { auth } from "@/auth";
import { AuthShell } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";

import { signInWithKeycloak } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");

  const { next } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  return (
    <AuthShell>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Sign in to Orbitask
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          Plan, track, and ship together. Live updates, assignments, and files
          in one calm workspace.
        </p>
      </div>

      <form action={signInWithKeycloak} className="mt-6">
        <input type="hidden" name="next" value={safeNext} />
        <SubmitButton variant="brand" className="gap-2">
          <KeycloakMark />
          Continue with Keycloak
          <ArrowRight className="ml-auto size-4" />
        </SubmitButton>
      </form>

      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        You will be redirected to Keycloak. Your password never touches
        Orbitask.
      </p>
    </AuthShell>
  );
}

function KeycloakMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="currentColor"
        d="M12 2 3 7v10l9 5 9-5V7l-9-5Zm0 2.3 7 3.9v7.6l-7 3.9-7-3.9V8.2l7-3.9Zm-3.2 4.2-2.3 3.5 2.3 3.5h2.1L8.6 12l2.3-3.5H8.8Zm4.3 0L10.8 12l2.3 3.5h2.1L12.9 12l2.3-3.5h-2.1Z"
      />
    </svg>
  );
}
