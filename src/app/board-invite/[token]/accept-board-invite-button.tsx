"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { acceptBoardInvite } from "@/features/boards/collaborator-actions";

export function AcceptBoardInviteButton({
  token,
  label = "Join board",
}: {
  token: string;
  label?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      size="lg"
      className="h-11 w-full gap-2 rounded-xl"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          const result = await acceptBoardInvite(token);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("You joined the board.");
          router.push(`/b/${result.data.boardId}`);
          router.refresh();
        });
      }}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <ArrowRight className="size-4" />
      )}
      {label}
    </Button>
  );
}
