"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Search,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createWorkspaceInvite } from "@/features/workspaces/actions";
import {
  inviteKeycloakUser,
  searchWorkspacePeople,
} from "@/features/workspaces/keycloak-invite-actions";
import type { KeycloakCandidate } from "@/lib/types";

export function InviteDialog({
  workspaceId,
  workspaceName,
  open,
  onOpenChange,
  canInviteAdmins = true,
}: {
  workspaceId: string;
  workspaceName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canInviteAdmins?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [role, setRole] = useState<"MEMBER" | "ADMIN">("MEMBER");
  const [tab, setTab] = useState("people");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KeycloakCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const searchSeq = useRef(0);

  useEffect(() => {
    if (!open) {
      setLink(null);
      setCopied(false);
      setRole("MEMBER");
      setTab("people");
      setQuery("");
      setResults([]);
      setSearching(false);
      setSearchError(null);
      setInvitingId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || tab !== "people") return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    const seq = ++searchSeq.current;
    setSearching(true);
    setSearchError(null);
    const timer = window.setTimeout(async () => {
      const result = await searchWorkspacePeople({
        workspaceId,
        query: trimmed,
      });
      if (seq !== searchSeq.current) return;
      setSearching(false);
      if (!result.ok) {
        setSearchError(result.error);
        setResults([]);
        return;
      }
      setResults(result.data);
    }, 280);

    return () => {
      window.clearTimeout(timer);
      searchSeq.current += 1;
    };
  }, [open, tab, query, workspaceId]);

  function generate() {
    startTransition(async () => {
      const result = await createWorkspaceInvite({ workspaceId, role });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setLink(`${window.location.origin}/invite/${result.data.token}`);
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

  function invite(person: KeycloakCandidate) {
    setInvitingId(person.id);
    startTransition(async () => {
      const result = await inviteKeycloakUser({
        workspaceId,
        keycloakUserId: person.id,
        role,
      });
      setInvitingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setResults((current) =>
        current.map((candidate) =>
          candidate.id === person.id
            ? { ...candidate, status: result.data.status }
            : candidate,
        ),
      );
      toast.success(
        result.data.status === "member"
          ? `${result.data.name} is now a member.`
          : `Invitation ready for ${result.data.name}.`,
      );
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add people to “{workspaceName}”</DialogTitle>
          <DialogDescription>
            Find a teammate in Keycloak, or create a secure link they can use
            to join.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
          <span className="text-xs font-medium text-muted-foreground">
            Invite as
          </span>
          <Select
            value={role}
            onValueChange={(value) => setRole(value as "MEMBER" | "ADMIN")}
          >
            <SelectTrigger
              className="h-7 w-[240px]"
              aria-label="Invite role"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MEMBER">Member — can edit work</SelectItem>
              {canInviteAdmins && (
                <SelectItem value="ADMIN">
                  Admin — can manage people
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="people" className="gap-1.5">
              <Search className="size-3.5" />
              Search people
            </TabsTrigger>
            <TabsTrigger value="link" className="gap-1.5">
              <Link2 className="size-3.5" />
              Invite link
            </TabsTrigger>
          </TabsList>

          <TabsContent value="people" className="mt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, username, or email"
                className="pl-9"
                autoFocus
                autoComplete="off"
              />
            </div>

            <div className="mt-3 min-h-36 overflow-hidden rounded-lg border border-border/70">
              {query.trim().length < 2 ? (
                <div className="flex min-h-36 flex-col items-center justify-center px-6 text-center">
                  <Search className="size-5 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">
                    Search your Keycloak directory
                  </p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    Type at least two characters. Existing Orbitask users join
                    immediately; new users join on their next sign-in.
                  </p>
                </div>
              ) : searching ? (
                <div className="flex min-h-36 items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Searching Keycloak…
                </div>
              ) : searchError ? (
                <div className="flex min-h-36 flex-col items-center justify-center px-6 text-center">
                  <p className="text-sm font-medium">Search unavailable</p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    {searchError}
                  </p>
                </div>
              ) : results.length === 0 ? (
                <div className="flex min-h-36 flex-col items-center justify-center px-6 text-center">
                  <p className="text-sm font-medium">No people found</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Try a different name or email.
                  </p>
                </div>
              ) : (
                <div className="max-h-64 divide-y divide-border/60 overflow-y-auto">
                  {results.map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center gap-3 px-3 py-2.5"
                    >
                      <UserAvatar name={person.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {person.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {person.email} · {person.username}
                        </p>
                      </div>
                      {person.status === "member" ? (
                        <Badge variant="secondary">Member</Badge>
                      ) : person.status === "invited" ? (
                        <Badge variant="outline">Invited</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={() => invite(person)}
                          disabled={pending || invitingId === person.id}
                        >
                          {invitingId === person.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="size-3.5" />
                          )}
                          Invite
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Direct invites are tied to the person&apos;s Keycloak email.
              Pending invites expire after 7 days and can be revoked from
              Members.
            </p>
          </TabsContent>

          <TabsContent value="link" className="mt-3">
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
                  <Button
                    variant="outline"
                    onClick={copy}
                    className="shrink-0"
                  >
                    {copied ? (
                      <Check className="size-4 text-emerald-500" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200/90">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                  <p>
                    This link is shown only once. It expires in 7 days, can be
                    used once, and can be revoked from Members.
                  </p>
                </div>
                <Button
                  className="w-full"
                  variant="secondary"
                  onClick={() => onOpenChange(false)}
                >
                  Done
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg border border-dashed border-border/80 px-4 py-6 text-center">
                  <Link2 className="mx-auto size-5 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">
                    Share a one-time link
                  </p>
                  <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    Anyone with the link can join this workspace once, with the
                    role selected above.
                  </p>
                  <Button
                    onClick={generate}
                    disabled={pending}
                    className="mt-3 gap-1.5"
                    variant="outline"
                  >
                    {pending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Link2 className="size-4" />
                    )}
                    Generate invite link
                  </Button>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  No email is sent. Copy the link and share it privately with
                  your teammate.
                </p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
