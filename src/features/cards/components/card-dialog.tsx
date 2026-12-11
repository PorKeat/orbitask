"use client";

import {
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import Lightbox from "yet-another-react-lightbox";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Plus,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  ManageLabelsDialog,
} from "@/features/boards/components/board-settings";
import type {
  BoardCard,
  BoardLabel,
  BoardMember,
  PresenceUser,
} from "@/features/boards/types";
import { deleteAttachment } from "@/features/attachments/actions";
import {
  addChecklistItem,
  createChecklist,
  deleteCard,
  deleteChecklist,
  deleteChecklistItem,
  duplicateCard,
  setCardCover,
  toggleCardLabel,
  toggleCardMember,
  toggleCardWatch,
  toggleChecklistItem,
  updateCard,
} from "@/features/cards/actions";
import { UserAvatar } from "@/components/user-avatar";
import { readableOn } from "@/lib/covers";
import { formatDueDate, isOverdue } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CardDialog({
  open,
  onOpenChange,
  card,
  listName,
  boardId,
  labels,
  members,
  currentUser,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: BoardCard;
  listName: string;
  boardId: string;
  labels: BoardLabel[];
  members: BoardMember[];
  currentUser: PresenceUser;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [savedFlash, setSavedFlash] = useState<"title" | "description" | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [dueOpen, setDueOpen] = useState(false);
  const [manageLabelsOpen, setManageLabelsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [checklistTitle, setChecklistTitle] = useState("");
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setTitle(card.title);
  }, [card.id, card.title]);

  useEffect(() => {
    setDescription(card.description);
  }, [card.id, card.description]);

  const attachments = card.attachments;
  const cover = attachments.find((attachment) => attachment.isCover);
  const imageAttachments = useMemo(
    () => attachments.filter((attachment) => attachment.mimeType.startsWith("image/")),
    [attachments],
  );
  const dueDate = card.dueAt ? new Date(card.dueAt) : undefined;
  const watching = card.watchers.length > 0;

  function saveTitle() {
    const next = title.trim();
    if (!next) {
      setTitle(card.title);
      toast.error("Card title cannot be empty.");
      return;
    }
    if (next === card.title) return;
    startTransition(async () => {
      const result = await updateCard({ cardId: card.id, title: next });
      if (!result.ok) {
        toast.error(result.error);
        setTitle(card.title);
        return;
      }
      setSavedFlash("title");
      window.setTimeout(() => setSavedFlash(null), 1500);
      router.refresh();
    });
  }

  function saveDescription() {
    if (description === card.description) return;
    startTransition(async () => {
      const result = await updateCard({
        cardId: card.id,
        description,
      });
      if (!result.ok) {
        toast.error(result.error);
        setDescription(card.description);
        return;
      }
      setSavedFlash("description");
      window.setTimeout(() => setSavedFlash(null), 1500);
      router.refresh();
    });
  }

  async function uploadFiles(files: File[]) {
    if (files.length === 0) return;
    setUploading(true);
    try {
      for (const file of files) {
        if (file.size > 15 * 1024 * 1024) {
          toast.error(`${file.name} is larger than 15 MB.`);
          continue;
        }
        const form = new FormData();
        form.append("file", file);
        form.append("boardId", boardId);
        form.append("cardId", card.id);
        const response = await fetch("/api/upload", { method: "POST", body: form });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Upload failed");
      }
      toast.success(files.length === 1 ? "Attachment added." : "Attachments added.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  const dropzone = useDropzone({
    onDrop: uploadFiles,
    noClick: true,
    noKeyboard: false,
    maxSize: 15 * 1024 * 1024,
    onDropRejected: () => toast.error("Use PNG, JPG, WebP, GIF, or PDF files under 15 MB."),
  });

  function handlePaste(event: React.ClipboardEvent) {
    const files = Array.from(event.clipboardData?.files ?? []).filter(
      (file) =>
        file.type.startsWith("image/") || file.type === "application/pdf",
    );
    if (files.length > 0) {
      event.preventDefault();
      void uploadFiles(files);
    }
  }

  function setDue(date: Date) {
    const next = new Date(date);
    next.setHours(17, 0, 0, 0);
    setDueOpen(false);
    startTransition(async () => {
      const result = await updateCard({
        cardId: card.id,
        dueAt: next.toISOString(),
      });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function clearDue() {
    setDueOpen(false);
    startTransition(async () => {
      const result = await updateCard({ cardId: card.id, dueAt: null });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function toggleLabel(labelId: string) {
    startTransition(async () => {
      const result = await toggleCardLabel({ cardId: card.id, labelId });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function toggleMember(userId: string) {
    startTransition(async () => {
      const result = await toggleCardMember({ cardId: card.id, userId });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function toggleWatching() {
    startTransition(async () => {
      const result = await toggleCardWatch(card.id);
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function toggleCompleted(completed: boolean) {
    startTransition(async () => {
      const result = await updateCard({
        cardId: card.id,
        completed,
      });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function addChecklist() {
    if (!checklistTitle.trim()) return;
    startTransition(async () => {
      const result = await createChecklist({
        cardId: card.id,
        title: checklistTitle,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setChecklistTitle("");
      setAddingChecklist(false);
      router.refresh();
    });
  }

  function addItem(checklistId: string) {
    const content = itemDrafts[checklistId]?.trim();
    if (!content) return;
    startTransition(async () => {
      const result = await addChecklistItem({ checklistId, content });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setItemDrafts((current) => ({ ...current, [checklistId]: "" }));
      router.refresh();
    });
  }

  function removeChecklist(checklistId: string) {
    startTransition(async () => {
      const result = await deleteChecklist(checklistId);
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function removeItem(itemId: string) {
    startTransition(async () => {
      const result = await deleteChecklistItem(itemId);
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function toggleItem(itemId: string, done: boolean) {
    startTransition(async () => {
      const result = await toggleChecklistItem({ itemId, done });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  function makeCover(attachmentId: string | null) {
    startTransition(async () => {
      const result = await setCardCover({ cardId: card.id, attachmentId });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(attachmentId ? "Cover updated." : "Cover removed.");
        router.refresh();
      }
    });
  }

  function removeAttachment(attachmentId: string) {
    startTransition(async () => {
      const result = await deleteAttachment(attachmentId);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success("Attachment deleted.");
        router.refresh();
      }
    });
  }

  function removeCard() {
    startTransition(async () => {
      const result = await deleteCard(card.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Card deleted.");
      setDeleteOpen(false);
      onOpenChange(false);
      router.refresh();
    });
  }

  const checklistTotal = card.checklists.reduce(
    (total, checklist) => total + checklist.items.length,
    0,
  );
  const checklistDone = card.checklists.reduce(
    (total, checklist) =>
      total + checklist.items.filter((item) => item.done).length,
    0,
  );
  const propertyChip =
    "inline-flex h-7 items-center gap-1.5 rounded-md border border-border/80 bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }

    void (async () => {
      const nextTitle = title.trim();
      const tasks = [
        ...(nextTitle && nextTitle !== card.title
          ? [updateCard({ cardId: card.id, title: nextTitle })]
          : []),
        ...(description !== card.description
          ? [updateCard({ cardId: card.id, description })]
          : []),
      ];

      if (tasks.length > 0) {
        const results = await Promise.all(tasks);
        for (const result of results) {
          if (!result.ok) {
            toast.error(result.error);
            break;
          }
        }
        router.refresh();
      }

      onOpenChange(false);
    })();
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[92dvh] w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl"
          onPaste={handlePaste}
        >
          <DialogTitle className="sr-only">{card.title}</DialogTitle>

          <div className="flex max-h-[92dvh] flex-col">
            {cover && (
              <button
                type="button"
                onClick={() => {
                  const index = imageAttachments.findIndex((item) => item.id === cover.id);
                  if (index >= 0) setLightboxIndex(index);
                }}
                className="relative block h-36 w-full shrink-0 bg-black/30 sm:h-44"
              >
                <Image
                  src={`/api/files/${cover.id}`}
                  alt=""
                  fill
                  sizes="(max-width: 768px) 100vw, 768px"
                  unoptimized
                  className="object-cover"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
              </button>
            )}

            <header className="shrink-0 border-b border-border/70 px-4 pt-3 pb-3.5 sm:px-6">
              <div className="flex items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                  In list{" "}
                  <span className="truncate font-medium text-foreground/80">
                    {listName}
                  </span>
                </p>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant={card.completed ? "secondary" : "outline"}
                    size="sm"
                    className="gap-1.5"
                    aria-label={
                      card.completed
                        ? "Mark card incomplete"
                        : "Mark card complete"
                    }
                    aria-pressed={card.completed}
                    onClick={() => toggleCompleted(!card.completed)}
                    disabled={pending}
                  >
                    <CheckCircle2
                      className={cn(
                        "size-4",
                        card.completed &&
                          "text-emerald-700 dark:text-emerald-400",
                      )}
                    />
                    <span className="hidden sm:inline">
                      {card.completed ? "Done" : "Mark done"}
                    </span>
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={watching ? "Stop watching card" : "Watch card"}
                    aria-pressed={watching}
                    onClick={toggleWatching}
                  >
                    {watching ? (
                      <Eye className="size-4" />
                    ) : (
                      <EyeOff className="size-4" />
                    )}
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Card actions"
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem
                        disabled={pending}
                        onSelect={() => {
                          startTransition(async () => {
                            const result = await duplicateCard(card.id);
                            if (!result.ok) toast.error(result.error);
                            else {
                              toast.success("Card duplicated.");
                              router.refresh();
                            }
                          });
                        }}
                      >
                        <Copy className="size-4" />
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setDeleteOpen(true)}
                      >
                        <Trash2 className="size-4" />
                        Delete card
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <DialogClose asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Close card"
                    >
                      <X className="size-4" />
                    </Button>
                  </DialogClose>
                </div>
              </div>

              <Textarea
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onBlur={saveTitle}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.blur();
                  }
                }}
                rows={1}
                maxLength={250}
                placeholder="Card title"
                className="field-sizing-content mt-0.5 min-h-8 max-h-32 resize-none rounded-md border-0 bg-transparent px-1 py-0.5 text-xl font-semibold tracking-tight shadow-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-0 dark:bg-transparent"
              />

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Popover open={labelsOpen} onOpenChange={setLabelsOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={propertyChip}
                      aria-label="Edit labels"
                    >
                      <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                      {card.labels.length === 0 ? (
                        <span className="text-muted-foreground">Labels</span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <span className="flex -space-x-0.5">
                            {card.labels.slice(0, 3).map(({ label }) => (
                              <span
                                key={label.id}
                                className="size-2 rounded-full ring-1 ring-background"
                                style={{ backgroundColor: label.color }}
                              />
                            ))}
                          </span>
                          <span>
                            {card.labels.length === 1
                              ? card.labels[0].label.name
                              : `${card.labels.length} labels`}
                          </span>
                        </span>
                      )}
                      <ChevronDown className="size-3 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      Labels
                    </p>
                    <div className="space-y-1">
                      {labels.map((label) => {
                        const active = card.labels.some(
                          (entry) => entry.labelId === label.id,
                        );
                        return (
                          <button
                            key={label.id}
                            type="button"
                            onClick={() => toggleLabel(label.id)}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                              active && "bg-muted",
                            )}
                          >
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: label.color }}
                            />
                            <span className="flex-1 truncate text-left">
                              {label.name}
                            </span>
                            {active && <Check className="size-3.5" />}
                          </button>
                        );
                      })}
                      {labels.length === 0 && (
                        <p className="px-2 py-1 text-xs text-muted-foreground">
                          No labels yet.
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2 w-full justify-start gap-1.5"
                      onClick={() => {
                        setLabelsOpen(false);
                        setManageLabelsOpen(true);
                      }}
                    >
                      <Plus className="size-3.5" />
                      Manage labels
                    </Button>
                  </PopoverContent>
                </Popover>

                <Popover open={membersOpen} onOpenChange={setMembersOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={propertyChip}
                      aria-label="Edit assignees"
                    >
                      <Users className="size-3.5 shrink-0 text-muted-foreground" />
                      {card.members.length === 0 ? (
                        <span className="text-muted-foreground">Assign</span>
                      ) : (
                        <span className="flex -space-x-1">
                          {card.members.slice(0, 3).map(({ user }) => (
                            <UserAvatar
                              key={user.id}
                              name={user.name}
                              image={user.image}
                              size="sm"
                              className="size-5 text-[8px] ring-2 ring-background"
                            />
                          ))}
                          {card.members.length > 3 && (
                            <span className="grid size-5 place-items-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground ring-2 ring-background">
                              +{card.members.length - 3}
                            </span>
                          )}
                        </span>
                      )}
                      <ChevronDown className="size-3 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      Assign members
                    </p>
                    <div className="max-h-56 space-y-1 overflow-y-auto">
                      {members.map((member) => {
                        const active = card.members.some(
                          (entry) => entry.userId === member.user.id,
                        );
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => toggleMember(member.user.id)}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                              active && "bg-muted",
                            )}
                          >
                            <UserAvatar
                              name={member.user.name}
                              image={member.user.image}
                              size="sm"
                            />
                            <span className="flex-1 truncate text-left">
                              {member.user.name}
                            </span>
                            {active && <Check className="size-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                    {!card.members.some(
                      (entry) => entry.userId === currentUser.id,
                    ) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-2 w-full justify-start gap-1.5"
                        onClick={() => toggleMember(currentUser.id)}
                      >
                        <UserPlus className="size-3.5" />
                        Assign to me
                      </Button>
                    )}
                  </PopoverContent>
                </Popover>

                <Popover open={dueOpen} onOpenChange={setDueOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        dueDate &&
                          isOverdue(dueDate) &&
                          !card.completed &&
                          "border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300",
                      )}
                      aria-label="Edit due date"
                    >
                      <CalendarDays
                        className={cn(
                          "size-3.5 shrink-0",
                          dueDate &&
                            isOverdue(dueDate) &&
                            !card.completed
                            ? "text-rose-600 dark:text-rose-300"
                            : "text-muted-foreground",
                        )}
                      />
                      {dueDate ? (
                        formatDueDate(dueDate)
                      ) : (
                        <span className="text-muted-foreground">Due date</span>
                      )}
                      <ChevronDown className="size-3 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={dueDate}
                      onSelect={(date) => {
                        if (date) setDue(date);
                      }}
                      autoFocus
                    />
                    <div className="flex items-center justify-between border-t border-border p-2">
                      <span className="text-[11px] text-muted-foreground">
                        Set at 5:00 PM
                      </span>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={clearDue}
                        disabled={!dueDate}
                      >
                        Clear
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>

                {checklistTotal > 0 && (
                  <span
                    className="inline-flex h-7 items-center gap-1.5 px-1 text-[11px] text-muted-foreground"
                    aria-label={`${checklistDone} of ${checklistTotal} checklist items complete`}
                  >
                    <CheckSquare className="size-3.5" />
                    {checklistDone}/{checklistTotal}
                  </span>
                )}

                {savedFlash === "title" && (
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Saved
                  </span>
                )}
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="space-y-7 px-4 py-5 sm:px-6">
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <FileText className="size-4 text-muted-foreground" />
                      Description
                    </h3>
                    {savedFlash === "description" && (
                      <span className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                        <Check className="size-3" />
                        Saved
                      </span>
                    )}
                  </div>
                  <Textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    onBlur={saveDescription}
                    placeholder="Add a more detailed description…"
                    rows={4}
                    className="min-h-24 resize-y border-border/70 bg-muted/20 text-sm leading-relaxed"
                  />
                </section>

                <section>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <CheckSquare className="size-4 text-muted-foreground" />
                      Checklists
                      {checklistTotal > 0 && (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {checklistDone}/{checklistTotal}
                        </span>
                      )}
                    </h3>
                    {!addingChecklist && (
                      <Button
                        variant="ghost"
                        size="xs"
                        className="gap-1"
                        onClick={() => setAddingChecklist(true)}
                      >
                        <Plus className="size-3.5" />
                        Add checklist
                      </Button>
                    )}
                  </div>

                  {checklistTotal > 0 && (
                    <Progress
                      value={Math.round(
                        (checklistDone / Math.max(checklistTotal, 1)) * 100,
                      )}
                      className="mt-2 h-1.5"
                    />
                  )}

                  {addingChecklist && (
                    <div className="mt-2 flex gap-1.5">
                      <Input
                        value={checklistTitle}
                        onChange={(event) => setChecklistTitle(event.target.value)}
                        placeholder="Checklist title"
                        maxLength={120}
                        autoFocus
                        className="h-8 text-xs"
                        onKeyDown={(event) => {
                          if (event.key === "Enter") addChecklist();
                          if (event.key === "Escape") setAddingChecklist(false);
                        }}
                      />
                      <Button
                        size="sm"
                        onClick={addChecklist}
                        disabled={pending}
                        aria-label="Add checklist"
                      >
                        Add
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setAddingChecklist(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}

                  <div className="mt-3 space-y-3">
                    {card.checklists.map((checklist) => {
                      const done = checklist.items.filter((item) => item.done).length;
                      return (
                        <div
                          key={checklist.id}
                          className="rounded-lg border border-border/60 bg-muted/15 p-3"
                        >
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium">{checklist.title}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {done} of {checklist.items.length} complete
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Delete checklist"
                              onClick={() => removeChecklist(checklist.id)}
                              disabled={pending}
                            >
                              <Trash2 className="size-3.5 text-muted-foreground" />
                            </Button>
                          </div>

                          <Progress
                            value={
                              checklist.items.length === 0
                                ? 0
                                : (done / checklist.items.length) * 100
                            }
                            className="mt-2 h-1"
                          />

                          <div className="mt-1.5 space-y-1">
                            {checklist.items.map((item) => (
                              <div
                                key={item.id}
                                className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-muted/50"
                              >
                                <Checkbox
                                  checked={item.done}
                                  onCheckedChange={(checked) =>
                                    toggleItem(item.id, checked === true)
                                  }
                                  aria-label={item.content}
                                />
                                <span
                                  className={cn(
                                    "flex-1 text-sm",
                                    item.done &&
                                      "text-muted-foreground line-through",
                                  )}
                                >
                                  {item.content}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  className="opacity-0 group-hover:opacity-100"
                                  aria-label="Delete item"
                                  onClick={() => removeItem(item.id)}
                                  disabled={pending}
                                >
                                  <X className="size-3.5" />
                                </Button>
                              </div>
                            ))}
                          </div>

                          <div className="mt-2 flex gap-1.5">
                            <Input
                              value={itemDrafts[checklist.id] ?? ""}
                              onChange={(event) =>
                                setItemDrafts((current) => ({
                                  ...current,
                                  [checklist.id]: event.target.value,
                                }))
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") addItem(checklist.id);
                              }}
                              placeholder="Add an item…"
                              className="h-8 bg-background/70 text-xs"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => addItem(checklist.id)}
                              disabled={pending}
                              aria-label="Add item"
                            >
                              Add
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <Paperclip className="size-4 text-muted-foreground" />
                      Attachments
                      {attachments.length > 0 && (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {attachments.length}
                        </span>
                      )}
                    </h3>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="gap-1"
                      onClick={() => dropzone.open()}
                      disabled={uploading}
                      aria-label="Add attachment"
                    >
                      <Plus className="size-3.5" />
                      Add
                    </Button>
                  </div>

                  {attachments.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {attachments.map((attachment) => {
                        const isImage = attachment.mimeType.startsWith("image/");
                        const imageIndex = imageAttachments.findIndex(
                          (item) => item.id === attachment.id,
                        );
                        return (
                          <div
                            key={attachment.id}
                            className="group relative overflow-hidden rounded-lg border border-border/70 bg-muted/20"
                          >
                            <button
                              type="button"
                              className="block w-full text-left"
                              onClick={() => {
                                if (isImage) setLightboxIndex(imageIndex);
                                else window.open(`/api/files/${attachment.id}`, "_blank");
                              }}
                            >
                              {isImage ? (
                                <span className="relative block h-24 w-full bg-black/20">
                                  <Image
                                    src={`/api/files/${attachment.id}?thumb=1`}
                                    alt={attachment.fileName}
                                    fill
                                    sizes="200px"
                                    unoptimized
                                    className="object-cover"
                                  />
                                  {attachment.isCover && (
                                    <span className="absolute top-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">
                                      Cover
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="flex h-24 items-center justify-center bg-muted/40">
                                  <FileText className="size-8 text-muted-foreground" />
                                </span>
                              )}
                            </button>
                            <div className="flex items-center gap-1 px-2 py-1.5">
                              <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                                {attachment.fileName}
                              </span>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label="Attachment options"
                                  >
                                    <MoreHorizontal className="size-3.5" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                  {isImage && (
                                    <DropdownMenuItem
                                      onSelect={() =>
                                        makeCover(
                                          attachment.isCover
                                            ? null
                                            : attachment.id,
                                        )
                                      }
                                    >
                                      <ImagePlus className="size-4" />
                                      {attachment.isCover
                                        ? "Remove cover"
                                        : "Set as cover"}
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem asChild>
                                    <a
                                      href={`/api/files/${attachment.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      <Download className="size-4" />
                                      Download
                                    </a>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => removeAttachment(attachment.id)}
                                  >
                                    <Trash2 className="size-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div
                    {...dropzone.getRootProps()}
                    className={cn(
                      "mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border/80 bg-muted/10 px-3 py-2.5 text-xs text-muted-foreground transition-colors",
                      dropzone.isDragActive && "border-primary bg-primary/10",
                      uploading && "opacity-70",
                    )}
                  >
                    <input {...dropzone.getInputProps()} />
                    <span className="flex items-center gap-1.5">
                      <Upload className="size-3.5" />
                      {uploading ? "Uploading…" : "Drop files or paste"}
                    </span>
                    <span className="hidden text-[11px] sm:inline">
                      Images or PDF · 15 MB
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="ml-auto"
                      onClick={(event) => {
                        event.stopPropagation();
                        dropzone.open();
                      }}
                      disabled={uploading}
                    >
                      Choose files
                    </Button>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ManageLabelsDialog
        boardId={boardId}
        labels={labels}
        open={manageLabelsOpen}
        onOpenChange={setManageLabelsOpen}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this card?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the card, its checklists, and attachments. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={removeCard} disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              Delete card
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Lightbox
        open={lightboxIndex >= 0}
        index={Math.max(lightboxIndex, 0)}
        close={() => setLightboxIndex(-1)}
        slides={imageAttachments.map((attachment) => ({
          src: `/api/files/${attachment.id}`,
          alt: attachment.fileName,
        }))}
      />
    </>
  );
}
