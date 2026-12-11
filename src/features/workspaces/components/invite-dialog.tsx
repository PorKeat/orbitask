"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Link2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createWorkspaceInvite } from "@/features/workspaces/actions";

export function InviteDialog({
  workspaceId,
  workspaceName,
  open,
  onOpenChange,
}: {
  workspaceId: string;
  workspaceName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [role, setRole] = useState<"MEMBER" | "ADMIN">("MEMBER");
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setLink(null);
      setCopied(false);
      setRole("MEMBER");
    }
  }, [open]);

  function generate() {
    startTransition(async () => {
      const result = await createWorkspaceInvite({ workspaceId, role });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const url = `${window.location.origin}/invite/${result.data.token}`;
      setLink(url);
      toast.success("Invite link created. Copy it now — it is shown once.");
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Invite link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not access the clipboard. Select the link to copy it.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share “{workspaceName}”</DialogTitle>
          <DialogDescription>
            Create a secure, single-use invite link. Anyone with the link can
            join this workspace as the role you choose.
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <div className="space-y-3">
            <Label htmlFor="invite-link">Invite link</Label>
            <div className="flex gap-2">
              <Input
                id="invite-link"
                readOnly
                value={link}
                className="font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button variant="outline" onClick={copy} className="shrink-0">
                {copied ? (
                  <Check className="size-4 text-emerald-500" />
                ) : (
                  <Copy className="size-4" />
                )}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200/90">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              <p>
                This link is shown only once. It expires in 7 days, can be used
                once, and can be revoked from Members.
              </p>
            </div>
            <Button className="w-full" variant="secondary" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={role}
                onValueChange={(value) => setRole(value as "MEMBER" | "ADMIN")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMBER">
                    Member — can edit boards and cards
                  </SelectItem>
                  <SelectItem value="ADMIN">
                    Admin — can also invite and manage members
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button onClick={generate} disabled={pending} className="w-full">
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Link2 className="size-4" />
              )}
              Generate invite link
            </Button>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              No email is sent. Copy the link and share it privately with your
              teammate.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
