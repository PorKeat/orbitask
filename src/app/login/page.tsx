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
  const { next } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const session = await auth();
  if (session?.user) redirect(safeNext);

  return (
    <AuthShell>
      <div>
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.035em]">
          Welcome back.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Sign in to your little corner of Orbitask.
        </p>
      </div>

      <form action={signInWithKeycloak} className="mt-7">
        <input type="hidden" name="next" value={safeNext} />
        <SubmitButton
          variant="brand"
          className="h-11 w-full gap-2 rounded-xl text-[13px] font-semibold"
        >
          <KeycloakMark />
          Continue with Keycloak
          <ArrowRight className="ml-auto size-4" />
        </SubmitButton>
      </form>

      <div className="mt-4 rounded-xl border border-border/60 bg-muted/20 p-3">
        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand" />
          <span>
            <span className="font-medium text-foreground">Single sign-on.</span>{" "}
            You will be redirected to Keycloak. Your password never touches
            Orbitask.
          </span>
        </p>
      </div>

      <p className="mt-4 text-center text-[11px] text-muted-foreground">
        New to Orbitask? Ask your workspace admin for an invite.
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
