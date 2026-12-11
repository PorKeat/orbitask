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
  AlarmClock,
  CalendarDays,
  Check,
  CheckSquare,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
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
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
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
          className="max-h-[92dvh] w-[calc(100vw-1rem)] gap-0 overflow-y-auto p-0 sm:max-w-4xl"
          onPaste={handlePaste}
        >
          <DialogTitle className="sr-only">{card.title}</DialogTitle>

          {cover && (
            <button
              type="button"
              onClick={() => {
                const index = imageAttachments.findIndex((item) => item.id === cover.id);
                if (index >= 0) setLightboxIndex(index);
              }}
              className="relative block h-36 w-full bg-black/30 sm:h-44"
            >
              <Image
                src={`/api/files/${cover.id}`}
                alt=""
                fill
                sizes="(max-width: 896px) 100vw, 896px"
                unoptimized
                className="object-cover"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
            </button>
          )}

          <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0 space-y-5 p-4 sm:p-5">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <CheckSquare className="size-3.5" />
                  in list <span className="font-medium">{listName}</span>
                </p>
                <div className="mt-1 flex items-start gap-2">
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
                    className="field-sizing-content min-h-9 max-h-32 resize-none border-0 bg-transparent px-1 py-0.5 text-xl font-semibold tracking-tight shadow-none focus-visible:ring-0 sm:text-2xl dark:bg-transparent"
                  />
                  {savedFlash === "title" && (
                    <Check className="mt-2 size-4 text-emerald-700 dark:text-emerald-400" />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {card.labels.map(({ label }) => (
                  <span
                    key={label.id}
                    className="rounded-full px-2.5 py-1 text-[11px] font-medium"
                    style={{ backgroundColor: label.color, color: readableOn(label.color) }}
                  >
                    {label.name}
                  </span>
                ))}
                {dueDate && (
                  <span
                    className={cn(
                      "flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                      isOverdue(dueDate) && !card.completed
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        : "border-border bg-muted/50 text-muted-foreground",
                    )}
                  >
                    <AlarmClock className="size-3" />
                    {formatDueDate(dueDate)}
                  </span>
                )}
                {card.completed && (
                  <span className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <Check className="size-3" />
                    Completed
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2 text-[13px] font-semibold">
                    <FileText className="size-4 text-muted-foreground" />
                    Description
                  </Label>
                  {savedFlash === "description" && (
                    <span className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <Check className="size-3" /> Saved
                    </span>
                  )}
                </div>
                <Textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  onBlur={saveDescription}
                  placeholder="Add a more detailed description…"
                  rows={4}
                  className="min-h-24 resize-y bg-muted/30"
                />
              </div>

              <section className="space-y-3">
                <h3 className="flex items-center gap-2 text-[13px] font-semibold">
                  <CheckSquare className="size-4 text-muted-foreground" />
                  Checklists
                </h3>

                {checklistTotal > 0 && (
                  <Progress
                    value={Math.round((checklistDone / Math.max(checklistTotal, 1)) * 100)}
                    className="h-1.5"
                  />
                )}

                <div className="space-y-3">
                  {card.checklists.map((checklist) => {
                    const done = checklist.items.filter((item) => item.done).length;
                    return (
                      <div
                        key={checklist.id}
                        className="rounded-lg border border-border/70 bg-muted/20 p-3"
                      >
                        <div className="flex items-center gap-2">
                          <Progress
                            value={
                              checklist.items.length === 0
                                ? 0
                                : (done / checklist.items.length) * 100
                            }
                            className="h-1 flex-1"
                          />
                          <span className="w-8 text-right text-[11px] text-muted-foreground">
                            {done}/{checklist.items.length}
                          </span>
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
                        <p className="mt-2 text-sm font-medium">{checklist.title}</p>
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
                                  item.done && "text-muted-foreground line-through",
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
                            className="h-8 bg-background/60 text-xs"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addItem(checklist.id)}
                            disabled={pending}
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {addingChecklist ? (
                  <div className="flex gap-1.5">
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
                    <Button size="sm" onClick={addChecklist} disabled={pending}>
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
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setAddingChecklist(true)}
                  >
                    <Plus className="size-3.5" />
                    Add checklist
                  </Button>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-[13px] font-semibold">
                    <Paperclip className="size-4 text-muted-foreground" />
                    Attachments
                  </h3>
                  {attachments.length > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      {attachments.length}
                    </span>
                  )}
                </div>

                {attachments.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                                        attachment.isCover ? null : attachment.id,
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
                    "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-4 text-center transition-colors",
                    dropzone.isDragActive && "border-primary bg-primary/10",
                    uploading && "opacity-70",
                  )}
                >
                  <input {...dropzone.getInputProps()} />
                  {uploading ? (
                    <Loader2 className="size-5 animate-spin text-primary" />
                  ) : (
                    <span className="grid size-9 place-items-center rounded-full bg-muted">
                      <Upload className="size-4 text-muted-foreground" />
                    </span>
                  )}
                  <p className="text-xs font-medium">
                    {uploading
                      ? "Uploading…"
                      : "Drop files here, paste, or choose a file"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Images or PDF · max 15 MB
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-1 gap-1.5"
                    onClick={(event) => {
                      event.stopPropagation();
                      dropzone.open();
                    }}
                    disabled={uploading}
                  >
                    <ImageIcon className="size-3.5" />
                    Attach files
                  </Button>
                </div>
              </section>
            </div>

            <aside className="space-y-5 border-t border-border/70 bg-muted/15 p-4 md:border-t-0 md:border-l sm:p-5">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Add to card
                </p>

                <Popover open={labelsOpen} onOpenChange={setLabelsOpen}>
                  <PopoverTrigger asChild>
                    <SidebarAction
                      icon={Tag}
                      label="Labels"
                      value={
                        card.labels.length
                          ? card.labels.map((entry) => entry.label.name).join(", ")
                          : undefined
                      }
                    />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-64">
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
                              className="size-3 rounded-sm"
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
                    <SidebarAction
                      icon={Users}
                      label="Members"
                      value={
                        card.members.length
                          ? card.members
                              .map((entry) => entry.user.name)
                              .filter(Boolean)
                              .join(", ")
                          : undefined
                      }
                    />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-64">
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
                    <SidebarAction
                      icon={CalendarDays}
                      label="Due date"
                      value={dueDate ? formatDueDate(dueDate) : undefined}
                      danger={
                        dueDate ? isOverdue(dueDate) && !card.completed : false
                      }
                    />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-auto p-0">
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

                <div className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-muted/60">
                  <span className="flex items-center gap-2 text-sm">
                    <CheckSquare className="size-4 text-muted-foreground" />
                    Completed
                  </span>
                  <Switch
                    checked={card.completed}
                    onCheckedChange={(checked) => {
                      startTransition(async () => {
                        const result = await updateCard({
                          cardId: card.id,
                          completed: checked,
                        });
                        if (!result.ok) toast.error(result.error);
                        else router.refresh();
                      });
                    }}
                    aria-label="Mark card complete"
                  />
                </div>

                <button
                  type="button"
                  onClick={toggleWatching}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/60"
                >
                  <span className="flex items-center gap-2">
                    {watching ? (
                      <Eye className="size-4 text-muted-foreground" />
                    ) : (
                      <EyeOff className="size-4 text-muted-foreground" />
                    )}
                    {watching ? "Watching" : "Watch"}
                  </span>
                  {watching && <Check className="size-3.5 text-emerald-700 dark:text-emerald-400" />}
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Actions
                </p>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2"
                  onClick={() => {
                    startTransition(async () => {
                      const result = await duplicateCard(card.id);
                      if (!result.ok) toast.error(result.error);
                      else {
                        toast.success("Card duplicated.");
                        router.refresh();
                      }
                    });
                  }}
                  disabled={pending}
                >
                  <Copy className="size-4" />
                  Duplicate
                </Button>
                <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      className="w-full justify-start gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                      Delete card
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this card?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This deletes the card, its checklists, and attachments.
                        This cannot be undone.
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
              </div>

              {card.members.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Assigned
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {card.members.map(({ user }) => (
                      <span
                        key={user.id}
                        className="flex items-center gap-1.5 rounded-full border border-border bg-background/60 py-0.5 pr-2 pl-0.5 text-[11px]"
                      >
                        <UserAvatar
                          name={user.name}
                          image={user.image}
                          size="sm"
                          className="size-5"
                        />
                        {user.name?.split(" ")[0]}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </DialogContent>
      </Dialog>

      <ManageLabelsDialog
        boardId={boardId}
        labels={labels}
        open={manageLabelsOpen}
        onOpenChange={setManageLabelsOpen}
      />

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

function SidebarAction({
  icon: Icon,
  label,
  value,
  danger = false,
  className,
  ref,
  ...props
}: React.ComponentProps<"button"> & {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  danger?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted/60",
        className,
      )}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {value && (
          <span
            className={cn(
              "block truncate text-[11px] text-muted-foreground",
              danger && "text-rose-600 dark:text-rose-400",
            )}
          >
            {value}
          </span>
        )}
      </span>
    </button>
  );
}
