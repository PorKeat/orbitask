"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { acceptWorkspaceInvite } from "@/features/workspaces/actions";

export function JoinWorkspaceButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="brand"
      size="lg"
      className="w-full gap-2"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          const result = await acceptWorkspaceInvite(token);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("You joined the workspace.");
          router.push(`/w/${result.data.workspaceId}`);
          router.refresh();
        });
      }}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <ArrowRight className="size-4" />
      )}
      Join workspace
    </Button>
  );
}
