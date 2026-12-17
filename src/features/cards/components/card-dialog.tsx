"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import {
  Archive,
  ArrowRightLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  CircleAlert,
  CirclePlay,
  Copy,
  Diamond,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Hash,
  ImagePlus,
  Link2,
  ListTree,
  Loader2,
  MessageSquare,
  MapPin,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Target,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { methodologyProfile } from "@/lib/methodology";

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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CardLabelPicker } from "@/features/labels/components/label-picker";
import { StepTypeIcon } from "@/components/step-type-icon";
import { RichDescription } from "@/features/cards/components/rich-description";
import type {
  BoardCard,
  BoardLabel,
  BoardMember,
  BoardMilestone,
  BoardSprint,
  CardDetails,
  PresenceUser,
} from "@/features/boards/types";
import { deleteAttachment } from "@/features/attachments/actions";
import { setCardCustomField } from "@/features/custom-fields/actions";
import {
  addCardDependency,
  addChecklistItem,
  archiveCard,
  clearCardMembers,
  createChecklist,
  deleteCard,
  deleteChecklist,
  deleteChecklistItem,
  duplicateCard,
  getCardDetails,
  moveCardToEnd,
  removeCardDependency,
  setCardCover,
  toggleCardLabel,
  toggleCardMember,
  toggleCardWatch,
  toggleChecklistItem,
  updateCard,
  updateChecklist,
  updateChecklistItem,
} from "@/features/cards/actions";
import { CardCover } from "@/features/cards/components/card-cover";
import { CardWorkflowActions } from "@/features/cards/components/card-workflow-actions";
import { UserAvatar } from "@/components/user-avatar";
import {
  cardWorkflowNode,
  type BoardWorkflow,
} from "@/lib/workflow";
import { readableOn } from "@/lib/covers";
import { format, formatDistanceToNow, addDays } from "date-fns";
import { addComment, deleteComment } from "@/features/comments/actions";
import { formatDueDate, isOverdue } from "@/lib/format";
import { enqueueOfflineMutation } from "@/lib/offline-queue";
import { tryReloadForStaleBuild } from "@/lib/chunk-load-error";
import { PRIORITY_OPTIONS, priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

const Lightbox = dynamic(() => import("yet-another-react-lightbox"), {
  ssr: false,
});

const LocationPickerDialog = dynamic(
  () =>
    import("@/features/cards/components/location-picker-dialog").then(
      (module) => module.LocationPickerDialog,
    ),
  { ssr: false, loading: () => null },
);

type PendingUpload = {
  id: string;
  url: string;
  name: string;
};

const MAX_IMAGE_EDGE = 1800;
const LARGE_IMAGE_BYTES = 900_000;

async function optimizeImage(file: File): Promise<File> {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.size <= 300_000
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height),
    );

    if (scale === 1 && file.size <= LARGE_IMAGE_BYTES) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", 0.85);
    });
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}

function numericCoordinate(value: string) {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function focusAtEnd(input: HTMLInputElement) {
  requestAnimationFrame(() => {
    if (document.activeElement === input) {
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });
}

const RECURRENCE_LABELS: Record<string, string> = {
  NONE: "Does not repeat",
  DAILY: "Every day",
  WEEKLY: "Every week",
  MONTHLY: "Every month",
};

function ReadOnlyCardProperties({ card }: { card: BoardCard }) {
  const chip =
    "inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border border-border/80 bg-background/70 px-2 text-xs font-medium text-foreground";
  const dueDate = card.dueAt ? new Date(card.dueAt) : null;
  const checklistTotal = card.checklists.reduce(
    (total, checklist) => total + checklist.items.length,
    0,
  );
  const checklistDone = card.checklists.reduce(
    (total, checklist) =>
      total + checklist.items.filter((item) => item.done).length,
    0,
  );
  const hasProperties =
    card.labels.length > 0 ||
    card.members.length > 0 ||
    card.priority !== "NONE" ||
    Boolean(dueDate) ||
    card.recurrence !== "NONE" ||
    card.storyPoints !== null ||
    Boolean(card.sprint) ||
    Boolean(card.startDate) ||
    checklistTotal > 0;
  if (!hasProperties) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {card.labels.slice(0, 4).map(({ label }) => (
        <span
          key={label.id}
          title={label.name}
          className="inline-flex h-5 max-w-[140px] items-center rounded-full px-2 text-[10px] font-medium shadow-sm ring-1 ring-foreground/10"
          style={{
            backgroundColor: label.color,
            color: readableOn(label.color),
          }}
        >
          <span className="truncate">{label.name}</span>
        </span>
      ))}
      {card.labels.length > 4 && (
        <span className="inline-flex h-5 items-center rounded-full border border-border/70 bg-background/60 px-1.5 text-[10px] font-medium text-muted-foreground">
          +{card.labels.length - 4}
        </span>
      )}
      {card.members.length > 0 && (
        <span className={chip} title="Assignees">
          <Users className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="flex -space-x-1">
            {card.members.slice(0, 3).map(({ user }) => (
              <UserAvatar
                key={user.id}
                name={user.name}
                image={user.image}
                size="xs"
                className="ring-2 ring-background"
              />
            ))}
          </span>
          {card.members.length > 3 && (
            <span className="text-[10px] text-muted-foreground">
              +{card.members.length - 3}
            </span>
          )}
        </span>
      )}
      {card.priority !== "NONE" && (
        <span className={chip}>
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              priorityMeta(card.priority).dot,
            )}
          />
          {priorityMeta(card.priority).label}
        </span>
      )}
      {dueDate && (
        <span
          className={cn(
            chip,
            isOverdue(dueDate) &&
              !card.completed &&
              "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
          )}
        >
          <CalendarDays className="size-3.5 shrink-0" />
          {formatDueDate(dueDate)}
        </span>
      )}
      {card.recurrence !== "NONE" && (
        <span className={chip}>
          <Repeat className="size-3.5 shrink-0 text-muted-foreground" />
          {RECURRENCE_LABELS[card.recurrence] ?? card.recurrence}
        </span>
      )}
      {card.storyPoints !== null && (
        <span className={chip}>
          <Hash className="size-3.5 shrink-0 text-muted-foreground" />
          {card.storyPoints} pts
        </span>
      )}
      {card.sprint && (
        <span className={chip}>
          <ListTree className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{card.sprint.name}</span>
        </span>
      )}
      {card.startDate && (
        <span className={chip}>
          <CirclePlay className="size-3.5 shrink-0 text-muted-foreground" />
          {format(new Date(card.startDate), "MMM d")}
        </span>
      )}
      {checklistTotal > 0 && (
        <span className={chip}>
          <CheckSquare className="size-3.5 shrink-0 text-muted-foreground" />
          {checklistDone}/{checklistTotal}
        </span>
      )}
    </div>
  );
}

export function CardDialog({
  open,
  onOpenChange,
  card,
  listName,
  boardId,
  lists,
  labels,
  customFields,
  members,
  currentUser,
  allCards,
  sprints,
  milestones,
  methodology,
  definitionOfDone,
  workflow,
  canEdit = true,
  canComment = true,
  onPatchCard,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: BoardCard;
  listName: string;
  boardId: string;
  lists: Array<{ id: string; title: string }>;
  labels: BoardLabel[];
  customFields: Array<{
    id: string;
    name: string;
    type: "TEXT" | "NUMBER" | "SELECT";
    options: string[];
  }>;
  members: BoardMember[];
  currentUser: PresenceUser;
  allCards: BoardCard[];
  sprints: BoardSprint[];
  milestones: BoardMilestone[];
  methodology: string;
  definitionOfDone?: string | null;
  workflow: BoardWorkflow;
  canEdit?: boolean;
  canComment?: boolean;
  onPatchCard?: (
    cardId: string,
    updater: (card: BoardCard) => BoardCard,
  ) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [editingDescription, setEditingDescription] = useState(false);
  const [acceptanceCriteria, setAcceptanceCriteria] = useState(
    card.acceptanceCriteria ?? "",
  );
  const [savedFlash, setSavedFlash] = useState<"title" | "description" | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const pendingUrls = useRef(new Map<string, string>());

  useEffect(() => {
    const urls = pendingUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [dueOpen, setDueOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [checklistTitle, setChecklistTitle] = useState("");
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(
    null,
  );
  const [checklistEditTitle, setChecklistEditTitle] = useState("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemEditContent, setItemEditContent] = useState("");
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});
  const [commentBody, setCommentBody] = useState("");
  const [mentionOpen, setMentionOpen] = useState(false);
  const [details, setDetails] = useState<CardDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [sprintOpen, setSprintOpen] = useState(false);
  const profile = methodologyProfile(methodology);
  const [startOpen, setStartOpen] = useState(false);
  const [blockerOpen, setBlockerOpen] = useState(false);
  const [epicOpen, setEpicOpen] = useState(false);
  const [locationName, setLocationName] = useState(card.locationName ?? "");
  const [latitude, setLatitude] = useState(
    card.latitude !== null ? String(card.latitude) : "",
  );
  const [longitude, setLongitude] = useState(
    card.longitude !== null ? String(card.longitude) : "",
  );
  const [locationOpen, setLocationOpen] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState(
    Boolean(
      card.locationName ||
        card.latitude !== null ||
        card.longitude !== null ||
        card.parentId ||
        card.acceptanceCriteria ||
        card.customFields.some((entry) => entry.value),
    ),
  );

  useEffect(() => {
    setTitle(card.title);
  }, [card.id, card.title]);

  useEffect(() => {
    setDescription(card.description);
  }, [card.id, card.description]);

  useEffect(() => {
    setAcceptanceCriteria(card.acceptanceCriteria ?? "");
  }, [card.id, card.acceptanceCriteria]);

  useEffect(() => {
    setLocationName(card.locationName ?? "");
    setLatitude(card.latitude !== null ? String(card.latitude) : "");
    setLongitude(card.longitude !== null ? String(card.longitude) : "");
  }, [card.id, card.locationName, card.latitude, card.longitude]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setDetailsLoading(true);
    getCardDetails(card.id)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setDetails(result.data);
        else toast.error(result.error);
      })
      .finally(() => {
        if (!cancelled) setDetailsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, card.id, card._count.comments]);

  const attachments = card.attachments;
  const cover = attachments.find((attachment) => attachment.isCover);
  const imageAttachments = useMemo(
    () => attachments.filter((attachment) => attachment.mimeType.startsWith("image/")),
    [attachments],
  );
  const dueDate = card.dueAt ? new Date(card.dueAt) : undefined;
  const watching = card.watchers.length > 0;

  function saveTitle() {
    if (!canEdit) return;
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
    if (!canEdit) return;
    if (description === card.description) {
      setEditingDescription(false);
      return;
    }
    startTransition(async () => {
      const result = await updateCard({
        cardId: card.id,
        description,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSavedFlash("description");
      setEditingDescription(false);
      window.setTimeout(() => setSavedFlash(null), 1500);
      router.refresh();
    });
  }

  function cancelDescription() {
    setDescription(card.description);
    setEditingDescription(false);
  }

  function clearPending(ids: string[]) {
    for (const id of ids) {
      const url = pendingUrls.current.get(id);
      if (url) {
        URL.revokeObjectURL(url);
        pendingUrls.current.delete(id);
      }
    }
    setPendingUploads((current) =>
      current.filter((item) => !ids.includes(item.id)),
    );
  }

  async function uploadFiles(files: File[]) {
    if (!canEdit || files.length === 0) return;

    const accepted = files.filter((file) => {
      if (file.size > 15 * 1024 * 1024) {
        toast.error(`${file.name} is larger than 15 MB.`);
        return false;
      }
      return true;
    });
    if (accepted.length === 0) return;

    const pending = accepted
      .filter((file) => file.type.startsWith("image/"))
      .map((file) => {
        const id = crypto.randomUUID();
        const url = URL.createObjectURL(file);
        pendingUrls.current.set(id, url);
        return { id, url, name: file.name };
      });
    if (pending.length > 0) {
      setPendingUploads((current) => [...current, ...pending]);
    }

    setUploading(true);
    try {
      for (const file of accepted) {
        const prepared = await optimizeImage(file);
        const form = new FormData();
        form.append("file", prepared, prepared.name);
        form.append("boardId", boardId);
        form.append("cardId", card.id);
        const response = await fetch("/api/upload", {
          method: "POST",
          body: form,
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Upload failed");
      }
      toast.success(
        accepted.length === 1 ? "Attachment added." : "Attachments added.",
      );
      router.refresh();
      if (pending.length > 0) {
        window.setTimeout(
          () => clearPending(pending.map((item) => item.id)),
          800,
        );
      }
    } catch (error) {
      clearPending(pending.map((item) => item.id));
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  const dropzone = useDropzone({
    onDrop: uploadFiles,
    disabled: !canEdit,
    noClick: true,
    noKeyboard: false,
    maxSize: 15 * 1024 * 1024,
    onDropRejected: () => toast.error("Use PNG, JPG, WebP, GIF, or PDF files under 15 MB."),
  });

  function handlePaste(event: React.ClipboardEvent) {
    if (!canEdit) return;
    const clipboard = event.clipboardData;
    const directFiles = Array.from(clipboard?.files ?? []);
    const itemFiles = Array.from(clipboard?.items ?? [])
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    const files = (directFiles.length > 0 ? directFiles : itemFiles).filter(
      (file) =>
        file.type.startsWith("image/") || file.type === "application/pdf",
    );
    if (files.length > 0) {
      event.preventDefault();
      void uploadFiles(files);
    }
  }

  function patchCard(updater: (card: BoardCard) => BoardCard) {
    onPatchCard?.(card.id, updater);
  }

  function syncCard(
    task: () => Promise<{ ok: true } | { ok: false; error: string }>,
    onSuccess?: () => void,
  ) {
    void (async () => {
      try {
        const result = await task();
        if (!result.ok) {
          toast.error(result.error);
        } else {
          onSuccess?.();
        }
      } catch (error) {
        if (tryReloadForStaleBuild(error)) return;
        toast.error("Could not save the change. Check your connection.");
      }
      router.refresh();
    })();
  }

  function optimisticUpdateCard(input: Parameters<typeof updateCard>[0]) {
    if (!onPatchCard) return;
    patchCard((current) => {
      const next = { ...current };
      if (input.title !== undefined) next.title = input.title;
      if (input.description !== undefined) next.description = input.description;
      if (input.acceptanceCriteria !== undefined) {
        next.acceptanceCriteria = input.acceptanceCriteria;
      }
      if (input.dueAt !== undefined) {
        next.dueAt = input.dueAt ? new Date(input.dueAt) : null;
      }
      if (input.startDate !== undefined) {
        next.startDate = input.startDate ? new Date(input.startDate) : null;
      }
      if (input.completed !== undefined) {
        next.completed = input.completed;
        next.completedAt = input.completed ? new Date() : null;
      }
      if (input.priority !== undefined) next.priority = input.priority;
      if (input.recurrence !== undefined) next.recurrence = input.recurrence;
      if (input.storyPoints !== undefined) {
        next.storyPoints = input.storyPoints;
      }
      if (input.sprintId !== undefined) {
        next.sprintId = input.sprintId;
        next.sprint = input.sprintId
          ? (sprints.find((sprint) => sprint.id === input.sprintId) ?? null)
          : null;
      }
      if (input.milestoneId !== undefined) {
        next.milestoneId = input.milestoneId;
      }
      if (input.parentId !== undefined) {
        next.parentId = input.parentId;
        const parentCard = input.parentId
          ? allCards.find((entry) => entry.id === input.parentId)
          : null;
        next.parent = parentCard
          ? { id: parentCard.id, title: parentCard.title }
          : null;
      }
      if (input.locationName !== undefined) {
        next.locationName = input.locationName;
      }
      if (input.latitude !== undefined) next.latitude = input.latitude;
      if (input.longitude !== undefined) next.longitude = input.longitude;
      return next;
    });
  }

  function setDue(date: Date) {
    const next = new Date(date);
    next.setHours(17, 0, 0, 0);
    setDueOpen(false);
    patchCard((current) => ({ ...current, dueAt: next }));
    syncCard(() =>
      updateCard({
        cardId: card.id,
        dueAt: next.toISOString(),
      }),
    );
  }

  function setDueInDays(days: number) {
    setDue(addDays(new Date(), days));
  }

  function clearDue() {
    setDueOpen(false);
    patchCard((current) => ({ ...current, dueAt: null }));
    syncCard(() => updateCard({ cardId: card.id, dueAt: null }));
  }

  function setPriority(priority: (typeof PRIORITY_OPTIONS)[number]["value"]) {
    patchCard((current) => ({ ...current, priority }));
    syncCard(() => updateCard({ cardId: card.id, priority }));
  }

  function saveCustomField(fieldId: string, value: string) {
    startTransition(async () => {
      const result = await setCardCustomField({
        cardId: card.id,
        fieldId,
        value,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  const RECURRENCE_OPTIONS = [
    { value: "NONE", label: "Does not repeat" },
    { value: "DAILY", label: "Every day" },
    { value: "WEEKLY", label: "Every week" },
    { value: "MONTHLY", label: "Every month" },
  ] as const;

  function setRecurrence(recurrence: (typeof RECURRENCE_OPTIONS)[number]["value"]) {
    patchCard((current) => ({ ...current, recurrence }));
    syncCard(() => updateCard({ cardId: card.id, recurrence }));
  }

  async function refreshDetails() {
    const result = await getCardDetails(card.id);
    if (result.ok) setDetails(result.data);
  }

  function submitComment() {
    const body = commentBody.trim();
    if (!body) return;
    if (!navigator.onLine) {
      startTransition(async () => {
        await enqueueOfflineMutation(currentUser.id, {
          type: "add-comment",
          payload: { cardId: card.id, body, clientId: crypto.randomUUID() },
        });
        toast.success("Comment queued. It will appear after sync.");
        setCommentBody("");
      });
      return;
    }
    startTransition(async () => {
      const result = await addComment({ cardId: card.id, body });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCommentBody("");
      await refreshDetails();
    });
  }

  function removeComment(commentId: string) {
    startTransition(async () => {
      const result = await deleteComment(commentId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refreshDetails();
    });
  }

  function insertMention(name: string) {
    setCommentBody((current) =>
      `${current}${current && !current.endsWith(" ") ? " " : ""}@${name} `,
    );
    setMentionOpen(false);
  }

  function saveCardField(input: Parameters<typeof updateCard>[0]) {
    optimisticUpdateCard(input);
    syncCard(() => updateCard(input));
  }

  function saveLocation() {
    const lat = latitude.trim() === "" ? null : Number(latitude);
    const lng = longitude.trim() === "" ? null : Number(longitude);
    if (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
      toast.error("Latitude must be between -90 and 90.");
      return;
    }
    if (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180)) {
      toast.error("Longitude must be between -180 and 180.");
      return;
    }
    saveCardField({
      cardId: card.id,
      locationName: locationName.trim() || null,
      latitude: lat,
      longitude: lng,
    });
  }

  function addDependency(blockerId: string) {
    setBlockerOpen(false);
    startTransition(async () => {
      const result = await addCardDependency({
        cardId: card.id,
        blockerId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refreshDetails();
      router.refresh();
    });
  }

  function removeDependency(dependencyId: string) {
    startTransition(async () => {
      const result = await removeCardDependency(dependencyId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refreshDetails();
      router.refresh();
    });
  }

  function toggleLabel(labelId: string) {
    const label = labels.find((entry) => entry.id === labelId);
    const attached = card.labels.some((entry) => entry.labelId === labelId);
    if (label) {
      patchCard((current) => ({
        ...current,
        labels: attached
          ? current.labels.filter((entry) => entry.labelId !== labelId)
          : [
              ...current.labels.filter((entry) => entry.labelId !== labelId),
              { labelId, label },
            ],
      }));
    }
    syncCard(() => toggleCardLabel({ cardId: card.id, labelId }));
  }

  function toggleMember(userId: string) {
    const member = members.find((entry) => entry.userId === userId);
    const attached = card.members.some((entry) => entry.userId === userId);
    if (member) {
      patchCard((current) => ({
        ...current,
        members: attached
          ? current.members.filter((entry) => entry.userId !== userId)
          : [
              ...current.members.filter((entry) => entry.userId !== userId),
              { userId, user: member.user },
            ],
      }));
    }
    syncCard(() => toggleCardMember({ cardId: card.id, userId }));
  }

  function clearMembers() {
    setMembersOpen(false);
    setMemberSearch("");
    patchCard((current) => ({ ...current, members: [] }));
    syncCard(() => clearCardMembers(card.id));
  }

  function toggleWatching() {
    const watchingNow = card.watchers.some(
      (entry) => entry.userId === currentUser.id,
    );
    patchCard((current) => ({
      ...current,
      watchers: watchingNow
        ? current.watchers.filter((entry) => entry.userId !== currentUser.id)
        : [...current.watchers, { userId: currentUser.id }],
    }));
    syncCard(() => toggleCardWatch(card.id));
  }

  function toggleCardCompleted() {
    const next = !card.completed;
    patchCard((current) => ({
      ...current,
      completed: next,
      completedAt: next ? new Date() : null,
    }));
    syncCard(() => updateCard({ cardId: card.id, completed: next }));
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
    if (editingChecklistId === checklistId) cancelChecklistEdit();
    patchCard((current) => ({
      ...current,
      checklists: current.checklists.filter(
        (checklist) => checklist.id !== checklistId,
      ),
    }));
    syncCard(() => deleteChecklist(checklistId));
  }

  function removeItem(itemId: string) {
    if (editingItemId === itemId) cancelItemEdit();
    patchCard((current) => ({
      ...current,
      checklists: current.checklists.map((checklist) => ({
        ...checklist,
        items: checklist.items.filter((item) => item.id !== itemId),
      })),
    }));
    syncCard(() => deleteChecklistItem(itemId));
  }

  function startChecklistEdit(checklistId: string, title: string) {
    setAddingChecklist(false);
    setEditingItemId(null);
    setItemEditContent("");
    setEditingChecklistId(checklistId);
    setChecklistEditTitle(title);
  }

  function cancelChecklistEdit() {
    setEditingChecklistId(null);
    setChecklistEditTitle("");
  }

  function saveChecklistTitle(checklistId: string) {
    const title = checklistEditTitle.trim();
    if (!title) {
      toast.error("Checklist title is required.");
      return;
    }
    const checklist = card.checklists.find((entry) => entry.id === checklistId);
    if (!checklist) {
      cancelChecklistEdit();
      return;
    }
    if (title === checklist.title) {
      cancelChecklistEdit();
      return;
    }
    patchCard((current) => ({
      ...current,
      checklists: current.checklists.map((entry) =>
        entry.id === checklistId ? { ...entry, title } : entry,
      ),
    }));
    cancelChecklistEdit();
    syncCard(() => updateChecklist({ checklistId, title }));
  }

  function startItemEdit(itemId: string, content: string) {
    setEditingChecklistId(null);
    setChecklistEditTitle("");
    setEditingItemId(itemId);
    setItemEditContent(content);
  }

  function cancelItemEdit() {
    setEditingItemId(null);
    setItemEditContent("");
  }

  function saveItemContent(itemId: string, currentContent: string) {
    const content = itemEditContent.trim();
    if (!content) {
      toast.error("Item text is required.");
      return;
    }
    if (content === currentContent) {
      cancelItemEdit();
      return;
    }
    patchCard((current) => ({
      ...current,
      checklists: current.checklists.map((checklist) => ({
        ...checklist,
        items: checklist.items.map((item) =>
          item.id === itemId ? { ...item, content } : item,
        ),
      })),
    }));
    cancelItemEdit();
    syncCard(() => updateChecklistItem({ itemId, content }));
  }

  function toggleItem(itemId: string, done: boolean) {
    patchCard((current) => ({
      ...current,
      checklists: current.checklists.map((checklist) => ({
        ...checklist,
        items: checklist.items.map((item) =>
          item.id === itemId ? { ...item, done } : item,
        ),
      })),
    }));
    syncCard(() => toggleChecklistItem({ itemId, done }));
  }

  async function makeCover(attachmentId: string | null) {
    if (coverBusy) return;
    const previousCoverId =
      card.attachments.find((attachment) => attachment.isCover)?.id ?? null;
    const applyCover = (coverId: string | null) =>
      patchCard((current) => ({
        ...current,
        attachments: current.attachments.map((attachment) => ({
          ...attachment,
          isCover: coverId !== null && attachment.id === coverId,
        })),
      }));

    setCoverBusy(true);
    applyCover(attachmentId);
    try {
      const result = await setCardCover({ cardId: card.id, attachmentId });
      if (!result.ok) {
        applyCover(previousCoverId);
        toast.error(result.error);
        return;
      }
      toast.success(attachmentId ? "Cover updated." : "Cover removed.");
      router.refresh();
    } catch (error) {
      if (tryReloadForStaleBuild(error)) return;
      applyCover(previousCoverId);
      toast.error("Could not save the cover. Check your connection.");
    } finally {
      setCoverBusy(false);
    }
  }

  function removeAttachment(attachmentId: string) {
    patchCard((current) => ({
      ...current,
      attachments: current.attachments.filter(
        (attachment) => attachment.id !== attachmentId,
      ),
    }));
    syncCard(
      () => deleteAttachment(attachmentId),
      () => toast.success("Attachment deleted."),
    );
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

  function archiveCurrentCard() {
    startTransition(async () => {
      const result = await archiveCard(card.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Card archived.");
      onOpenChange(false);
      router.refresh();
    });
  }

  function moveToList(listId: string) {
    if (listId === card.listId) return;
    startTransition(async () => {
      const result = await moveCardToEnd({ cardId: card.id, listId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Card moved.");
      onOpenChange(false);
      router.refresh();
    });
  }

  function copyCardLink() {
    const url = `${window.location.origin}/b/${boardId}?card=${card.id}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Card link copied."))
      .catch(() => toast.error("Could not copy the card link."));
  }

  function scrollToSection(id: string) {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const run = () => {
      document.getElementById(id)?.scrollIntoView({
        block: "start",
        behavior: reduced ? "auto" : "smooth",
      });
    };
    requestAnimationFrame(() => requestAnimationFrame(run));
  }

  function openChecklist() {
    if (!canEdit) return;
    setAddingChecklist(true);
    scrollToSection("card-checklists");
  }

  function openChecklistChip() {
    if (!canEdit) return;
    if (card.checklists.length === 0) {
      openChecklist();
      return;
    }
    setAddingChecklist(false);
    scrollToSection("card-checklists");
  }

  function openRelationships() {
    setShowMoreFields(true);
    scrollToSection("card-relationships");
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
  const blockerCount = details?.dependencies?.blockers.length ?? 0;
  const blockingCount = details?.dependencies?.blocking.length ?? 0;
  const memberQuery = memberSearch.trim().toLowerCase();
  const visibleMembers = memberQuery
    ? members.filter((member) =>
        (member.user.name ?? "").toLowerCase().includes(memberQuery),
      )
    : members;
  const workflowNode = cardWorkflowNode(workflow, card);
  const workflowStepType = workflowNode?.stepType;
  const showHeaderStatusBadge = Boolean(
    workflowNode &&
      workflowStepType &&
      workflowStepType.behaviors.showBadge &&
      workflowStepType.id !== "standard",
  );
  const propertyChip =
    "inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 sm:h-7";
  const propertyChipIdle =
    "border-border/75 bg-background/55 text-muted-foreground hover:bg-muted/40 hover:text-foreground";
  const propertyChipActive =
    "border-foreground/15 bg-muted/55 text-foreground hover:bg-muted/70";

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }

    void (async () => {
      const nextTitle = title.trim();
      const tasks = [
        ...(canEdit && nextTitle && nextTitle !== card.title
          ? [updateCard({ cardId: card.id, title: nextTitle })]
          : []),
        ...(canEdit && description !== card.description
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
          tabIndex={-1}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLDivElement | null)?.focus();
          }}
          onPointerDownOutside={(event) => {
            if (lightboxIndex >= 0) event.preventDefault();
          }}
          onFocusOutside={(event) => {
            if (lightboxIndex >= 0) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (lightboxIndex >= 0) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (lightboxIndex >= 0) {
              event.preventDefault();
              setLightboxIndex(-1);
              return;
            }
            if (editingChecklistId) {
              event.preventDefault();
              cancelChecklistEdit();
              return;
            }
            if (editingItemId) {
              event.preventDefault();
              cancelItemEdit();
            }
          }}
          className="h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:h-[min(92dvh,900px)] sm:max-w-[1120px]"
          onPaste={handlePaste}
        >
          <DialogTitle className="sr-only">{card.title}</DialogTitle>

          <div className="flex h-full min-h-0 flex-col">
            {cover && (
              <button
                type="button"
                aria-label="Open cover image"
                onClick={() => {
                  const index = imageAttachments.findIndex((item) => item.id === cover.id);
                  if (index >= 0) setLightboxIndex(index);
                }}
                className="relative block h-36 w-full shrink-0 overflow-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-44"
              >
                <CardCover
                  attachmentId={cover.id}
                  className="h-full w-full"
                  sizes="(max-width: 768px) 100vw, 768px"
                  thumb={false}
                />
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
                  {workflowNode &&
                    workflowStepType &&
                    showHeaderStatusBadge && (
                      <span
                        title={workflowStepType.description}
                        className="ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 bg-background/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                      >
                        <span style={{ color: workflowStepType.color }}>
                          <StepTypeIcon
                            icon={workflowStepType.icon}
                            className="size-3"
                          />
                        </span>
                        <span className="max-w-24 truncate">
                          {workflowNode.label}
                        </span>
                      </span>
                    )}
                </p>

                <div className="flex shrink-0 items-center gap-1">
                  {canEdit && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={
                            card.completed
                              ? "Mark card incomplete"
                              : "Mark card complete"
                          }
                          aria-pressed={card.completed}
                          onClick={toggleCardCompleted}
                          disabled={pending}
                        >
                          <CheckCircle2
                            className={cn(
                              "size-4",
                              card.completed &&
                                "text-emerald-600 dark:text-emerald-400",
                            )}
                          />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {card.completed
                          ? "Mark card incomplete"
                          : "Mark card complete"}
                      </TooltipContent>
                    </Tooltip>
                  )}

                  {canEdit && (
                    <CardWorkflowActions
                      card={card}
                      workflow={workflow}
                      onTransitioned={() => handleOpenChange(false)}
                    />
                  )}

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={
                          watching ? "Stop watching card" : "Watch card"
                        }
                        aria-pressed={watching}
                        onClick={toggleWatching}
                      >
                        {watching ? (
                          <Eye className="size-4" />
                        ) : (
                          <EyeOff className="size-4" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {watching ? "Stop watching card" : "Watch card"}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="lg:hidden"
                        aria-label="Jump to comments"
                        onClick={() => {
                          const reduced = window.matchMedia(
                            "(prefers-reduced-motion: reduce)",
                          ).matches;
                          document
                            .getElementById("card-comments-panel")
                            ?.scrollIntoView({
                              behavior: reduced ? "auto" : "smooth",
                              block: "start",
                            });
                        }}
                      >
                        <MessageSquare className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Jump to comments</TooltipContent>
                  </Tooltip>

                  {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Card actions"
                        title="Card actions"
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger disabled={pending}>
                          <ArrowRightLeft className="size-4" />
                          Move to list
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-52">
                          {lists.filter((list) => list.id !== card.listId)
                            .length === 0 ? (
                            <DropdownMenuItem disabled>
                              No other lists
                            </DropdownMenuItem>
                          ) : (
                            lists
                              .filter((list) => list.id !== card.listId)
                              .map((list) => (
                                <DropdownMenuItem
                                  key={list.id}
                                  disabled={pending}
                                  onSelect={() => moveToList(list.id)}
                                >
                                  {list.title}
                                </DropdownMenuItem>
                              ))
                          )}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuItem
                        disabled={pending}
                        onSelect={copyCardLink}
                      >
                        <Link2 className="size-4" />
                        Copy link
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={pending}
                        onSelect={toggleWatching}
                      >
                        {watching ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                        {watching ? "Stop watching" : "Watch card"}
                      </DropdownMenuItem>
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
                      <DropdownMenuItem
                        disabled={pending}
                        onSelect={archiveCurrentCard}
                      >
                        <Archive className="size-4" />
                        Archive card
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
                  )}

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DialogClose asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Close card"
                        >
                          <X className="size-4" />
                        </Button>
                      </DialogClose>
                    </TooltipTrigger>
                    <TooltipContent>Close card</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {canEdit ? (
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
              ) : (
                <h2 className="mt-0.5 px-1 py-0.5 text-xl font-semibold tracking-tight break-words">
                  {card.title}
                </h2>
              )}

              {canEdit && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Popover open={labelsOpen} onOpenChange={setLabelsOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.labels.length > 0
                          ? propertyChipActive
                          : propertyChipIdle,
                      )}
                      aria-label="Edit labels"
                    >
                      <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                      {card.labels.length === 0 ? (
                        <span>Labels</span>
                      ) : (
                        <span className="flex min-w-0 items-center gap-1">
                          <span className="flex shrink-0 -space-x-0.5">
                            {card.labels.slice(0, 3).map(({ label }) => (
                              <span
                                key={label.id}
                                className="size-2 rounded-full ring-1 ring-background"
                                style={{ backgroundColor: label.color }}
                              />
                            ))}
                          </span>
                          <span className="truncate">
                            {card.labels.length === 1
                              ? card.labels[0].label.name
                              : `${card.labels.length} labels`}
                          </span>
                        </span>
                      )}
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[320px] gap-0 p-3">
                    <CardLabelPicker
                      boardId={boardId}
                      labels={labels}
                      selectedLabelIds={
                        new Set(card.labels.map((entry) => entry.labelId))
                      }
                      onToggle={toggleLabel}
                      pending={pending}
                      canEdit={canEdit}
                      onClose={() => setLabelsOpen(false)}
                    />
                  </PopoverContent>
                </Popover>

                <Popover
                  open={membersOpen}
                  onOpenChange={(open) => {
                    setMembersOpen(open);
                    if (!open) setMemberSearch("");
                  }}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.members.length > 0
                          ? propertyChipActive
                          : propertyChipIdle,
                      )}
                      aria-label="Edit assignees"
                    >
                      <Users className="size-3.5 shrink-0 text-muted-foreground" />
                      {card.members.length === 0 ? (
                        <span>Assign</span>
                      ) : (
                        <span className="flex -space-x-1">
                          {card.members.slice(0, 3).map(({ user }) => (
                            <UserAvatar
                              key={user.id}
                              name={user.name}
                              image={user.image}
                              size="xs"
                              className="ring-2 ring-background"
                            />
                          ))}
                          {card.members.length > 3 && (
                            <span className="grid size-5 place-items-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground ring-2 ring-background">
                              +{card.members.length - 3}
                            </span>
                          )}
                        </span>
                      )}
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Assign members
                      </p>
                      {card.members.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="h-6 px-1.5 text-[11px] text-muted-foreground"
                          onClick={clearMembers}
                        >
                          Unassign all
                        </Button>
                      )}
                    </div>
                    {members.length > 6 && (
                      <div className="relative mb-2">
                        <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={memberSearch}
                          onChange={(event) =>
                            setMemberSearch(event.target.value)
                          }
                          placeholder="Search members…"
                          aria-label="Search members"
                          className="h-8 pl-7 text-xs"
                        />
                      </div>
                    )}
                    <div className="max-h-56 space-y-1 overflow-y-auto">
                      {visibleMembers.map((member) => {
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
                      {visibleMembers.length === 0 && (
                        <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                          No matching members.
                        </p>
                      )}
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

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.priority === "NONE"
                          ? propertyChipIdle
                          : priorityMeta(card.priority).chip,
                      )}
                      aria-label="Edit priority"
                    >
                      <Flag className="size-3.5 shrink-0 text-muted-foreground" />
                      {card.priority !== "NONE" && (
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            priorityMeta(card.priority).dot,
                          )}
                        />
                      )}
                      <span>
                        {card.priority === "NONE"
                          ? "Priority"
                          : priorityMeta(card.priority).label}
                      </span>
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuRadioGroup
                      value={card.priority}
                      onValueChange={(value) =>
                        setPriority(
                          value as (typeof PRIORITY_OPTIONS)[number]["value"],
                        )
                      }
                    >
                      {PRIORITY_OPTIONS.map((priority) => (
                        <DropdownMenuRadioItem
                          key={priority.value}
                          value={priority.value}
                        >
                          <span
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              priority.dot,
                            )}
                          />
                          {priority.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Popover open={dueOpen} onOpenChange={setDueOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        dueDate
                          ? dueDate &&
                            isOverdue(dueDate) &&
                            !card.completed
                            ? "border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                            : propertyChipActive
                          : propertyChipIdle,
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
                        <span>Due date</span>
                      )}
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-auto p-0">
                    <div className="flex items-center gap-1 border-b border-border/70 p-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setDueInDays(0)}
                      >
                        Today
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setDueInDays(1)}
                      >
                        Tomorrow
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setDueInDays(7)}
                      >
                        Next week
                      </Button>
                    </div>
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

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.recurrence === "NONE"
                          ? propertyChipIdle
                          : propertyChipActive,
                      )}
                      aria-label="Edit recurrence"
                    >
                      <Repeat className="size-3.5 shrink-0 text-muted-foreground" />
                      <span>
                        {card.recurrence === "NONE"
                          ? "Repeat"
                          : card.recurrence === "DAILY"
                            ? "Daily"
                            : card.recurrence === "WEEKLY"
                              ? "Weekly"
                              : "Monthly"}
                      </span>
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-52">
                    <DropdownMenuRadioGroup
                      value={card.recurrence}
                      onValueChange={(value) =>
                        setRecurrence(
                          value as (typeof RECURRENCE_OPTIONS)[number]["value"],
                        )
                      }
                    >
                      {RECURRENCE_OPTIONS.map((option) => (
                        <DropdownMenuRadioItem
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>

                {profile.features.milestones && milestones.length > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          propertyChip,
                          card.milestoneId
                            ? propertyChipActive
                            : propertyChipIdle,
                        )}
                        aria-label="Edit milestone"
                      >
                        <Diamond className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">
                          {milestones.find(
                            (milestone) => milestone.id === card.milestoneId,
                          )?.name ?? "Milestone"}
                        </span>
                        <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                      <DropdownMenuRadioGroup
                        value={card.milestoneId ?? "__none"}
                        onValueChange={(value) =>
                          saveCardField({
                            cardId: card.id,
                            milestoneId: value === "__none" ? null : value,
                          })
                        }
                      >
                        <DropdownMenuRadioItem value="__none">
                          No milestone
                        </DropdownMenuRadioItem>
                        {milestones.map((milestone) => (
                          <DropdownMenuRadioItem
                            key={milestone.id}
                            value={milestone.id}
                          >
                            {milestone.name}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                {profile.features.sprints && (
                  <>
                <Popover open={pointsOpen} onOpenChange={setPointsOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.storyPoints !== null
                          ? propertyChipActive
                          : propertyChipIdle,
                      )}
                      aria-label="Edit story points"
                    >
                      <Hash className="size-3.5 shrink-0 text-muted-foreground" />
                      <span>
                        {card.storyPoints === null
                          ? "Points"
                          : `${card.storyPoints} pts`}
                      </span>
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-44 p-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 5, 8, 13, 21].map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setPointsOpen(false);
                            saveCardField({
                              cardId: card.id,
                              storyPoints: value,
                            });
                          }}
                          className={cn(
                            "rounded-md border border-border/70 py-1.5 text-xs font-medium transition-colors hover:bg-muted",
                            card.storyPoints === value && "bg-muted",
                          )}
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPointsOpen(false);
                        saveCardField({ cardId: card.id, storyPoints: null });
                      }}
                      className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted"
                    >
                      Clear
                    </button>
                  </PopoverContent>
                </Popover>

                <Popover open={sprintOpen} onOpenChange={setSprintOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.sprint ? propertyChipActive : propertyChipIdle,
                      )}
                      aria-label="Edit sprint"
                    >
                      <ListTree className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="max-w-32 truncate">
                        {card.sprint?.name ?? "Sprint"}
                      </span>
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-56 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSprintOpen(false);
                        saveCardField({ cardId: card.id, sprintId: null });
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                        !card.sprintId && "bg-muted",
                      )}
                    >
                      <span className="flex-1 text-left">Backlog</span>
                      {!card.sprintId && <Check className="size-3.5" />}
                    </button>
                    {sprints
                      .filter((sprint) => sprint.status !== "COMPLETED")
                      .map((sprint) => (
                        <button
                          key={sprint.id}
                          type="button"
                          onClick={() => {
                            setSprintOpen(false);
                            if (sprint.status === "ACTIVE") {
                              toast.warning(
                                "Active sprint scope change recorded.",
                              );
                            }
                            saveCardField({
                              cardId: card.id,
                              sprintId: sprint.id,
                            });
                          }}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                            card.sprintId === sprint.id && "bg-muted",
                          )}
                        >
                          <span className="flex-1 truncate text-left">
                            {sprint.name}
                          </span>
                          {sprint.status === "ACTIVE" && (
                            <CircleAlert
                              className="size-3 shrink-0 text-amber-500"
                              aria-label="Adding cards to an active sprint is recorded as a scope change"
                            />
                          )}
                          {card.sprintId === sprint.id && (
                            <Check className="size-3.5" />
                          )}
                        </button>
                      ))}
                  </PopoverContent>
                </Popover>
                  </>
                )}

                <Popover open={startOpen} onOpenChange={setStartOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        propertyChip,
                        card.startDate ? propertyChipActive : propertyChipIdle,
                      )}
                      aria-label="Edit start date"
                    >
                      <CirclePlay className="size-3.5 shrink-0 text-muted-foreground" />
                      <span>
                        {card.startDate
                          ? format(new Date(card.startDate), "MMM d")
                          : "Start"}
                      </span>
                      <ChevronDown className="size-3 shrink-0 text-muted-foreground/70" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={
                        card.startDate ? new Date(card.startDate) : undefined
                      }
                      onSelect={(date) => {
                        setStartOpen(false);
                        saveCardField({
                          cardId: card.id,
                          startDate: date ? date.toISOString() : null,
                        });
                      }}
                      autoFocus
                    />
                    <div className="flex justify-end border-t border-border p-2">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => {
                          setStartOpen(false);
                          saveCardField({ cardId: card.id, startDate: null });
                        }}
                      >
                        Clear
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>

                {(blockerCount > 0 || blockingCount > 0) && (
                  <button
                    type="button"
                    className={cn(
                      propertyChip,
                      "border-amber-500/30 bg-amber-500/10 text-amber-800 hover:bg-amber-500/15 dark:text-amber-200",
                    )}
                    onClick={openRelationships}
                    aria-label={
                      blockerCount > 0
                        ? `Blocked by ${blockerCount}${blockingCount > 0 ? `, blocking ${blockingCount}` : ""}. Show dependencies`
                        : `Blocking ${blockingCount}. Show dependencies`
                    }
                  >
                    <Link2 className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {blockerCount > 0
                        ? `Blocked by ${blockerCount}`
                        : `Blocking ${blockingCount}`}
                      {blockerCount > 0 && blockingCount > 0
                        ? ` · Blocking ${blockingCount}`
                        : ""}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  className={cn(
                    propertyChip,
                    card.checklists.length > 0
                      ? propertyChipActive
                      : propertyChipIdle,
                  )}
                  onClick={openChecklistChip}
                  aria-label={
                    card.checklists.length === 0
                      ? addingChecklist
                        ? "Jump to checklist"
                        : "Add checklist"
                      : checklistTotal > 0
                        ? `Checklist, ${checklistDone} of ${checklistTotal} complete`
                        : "Checklist"
                  }
                >
                  <CheckSquare className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>
                    {checklistTotal > 0
                      ? `Checklist ${checklistDone}/${checklistTotal}`
                      : "Checklist"}
                  </span>
                </button>

                <button
                  type="button"
                  className={cn(
                    propertyChip,
                    attachments.length > 0
                      ? propertyChipActive
                      : propertyChipIdle,
                  )}
                  onClick={() => dropzone.open()}
                  aria-label="Add attachment"
                >
                  <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>
                    {attachments.length > 0
                      ? `Attachment ${attachments.length}`
                      : "Attachment"}
                  </span>
                </button>

                {savedFlash === "title" && (
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Saved
                  </span>
                )}
              </div>
              )}
              {!canEdit && <ReadOnlyCardProperties card={card} />}
            </header>

            {!canEdit && (
              <div className="shrink-0 border-b border-border/60 bg-muted/20 px-4 py-2 text-[11px] font-medium text-muted-foreground sm:px-6">
                You have view-only access to this board.
                {canComment ? " You can add comments." : ""}
              </div>
            )}

            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_360px] lg:overflow-hidden">
              <div className="lg:min-h-0 lg:overflow-y-auto">
                <div className="space-y-7 px-4 py-5 sm:px-6">
                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <FileText className="size-4 text-muted-foreground" />
                      Description
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {savedFlash === "description" && (
                        <span className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                          <Check className="size-3" />
                          Saved
                        </span>
                      )}
                      {canEdit && !editingDescription && description.trim() ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="gap-1 text-muted-foreground"
                          onClick={() => setEditingDescription(true)}
                          disabled={pending}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {editingDescription && canEdit ? (
                    <div className="space-y-2">
                      <Textarea
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="Add a more detailed description…"
                        rows={5}
                        autoFocus
                        onKeyDown={(event) => {
                          if (
                            event.key === "Enter" &&
                            (event.metaKey || event.ctrlKey)
                          ) {
                            event.preventDefault();
                            saveDescription();
                          }
                          if (event.key === "Escape") {
                            event.preventDefault();
                            cancelDescription();
                          }
                        }}
                        className="min-h-28 resize-y border-border/70 bg-muted/20 text-sm leading-relaxed"
                      />

                      {pendingUploads.length > 0 && (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {pendingUploads.map((pending) => (
                            <div
                              key={pending.id}
                              className="relative h-20 overflow-hidden rounded-lg border border-border/70 bg-muted/20"
                            >
                              <Image
                                src={pending.url}
                                alt=""
                                fill
                                sizes="180px"
                                unoptimized
                                className="object-cover opacity-70"
                              />
                              <span className="absolute inset-0 grid place-items-center bg-background/35">
                                <Loader2 className="size-4 animate-spin text-foreground" />
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <ImagePlus className="size-3.5" />
                        Paste an image here to attach and preview it.
                      </p>

                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={cancelDescription}
                          disabled={pending}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={saveDescription}
                          disabled={pending}
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : description.trim() ? (
                    <RichDescription text={description} />
                  ) : canEdit ? (
                    <button
                      type="button"
                      onClick={() => setEditingDescription(true)}
                      className="w-full rounded-lg border border-dashed border-border/70 bg-muted/10 px-3 py-4 text-left text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:bg-muted/25 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      Add a more detailed description…
                    </button>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No description.
                    </p>
                  )}
                </section>

                {methodology === "AGILE" && (
                  <section>
                    <h3 className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold">
                      <Target className="size-4 text-muted-foreground" />
                      Acceptance criteria
                    </h3>
                    <p className="mb-2 text-[11px] leading-relaxed text-muted-foreground">
                      Agile / XP requires acceptance criteria before a story
                      enters active work.
                    </p>
                    {canEdit ? (
                      <Textarea
                        aria-label="Acceptance criteria"
                        value={acceptanceCriteria}
                        onChange={(event) =>
                          setAcceptanceCriteria(event.target.value)
                        }
                        onBlur={() => {
                          const next = acceptanceCriteria.trim();
                          if (next === (card.acceptanceCriteria ?? "")) return;
                          saveCardField({
                            cardId: card.id,
                            acceptanceCriteria: next || null,
                          });
                        }}
                        placeholder="As a user, I can… so that…"
                        rows={3}
                        className="min-h-20 resize-y border-border/70 bg-muted/20 text-sm leading-relaxed"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-sm leading-relaxed">
                        {card.acceptanceCriteria?.trim() || (
                          <span className="text-muted-foreground">
                            No acceptance criteria.
                          </span>
                        )}
                      </p>
                    )}
                  </section>
                )}

                {methodology === "HYBRID" && (
                  <section>
                    <h3 className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold">
                      <Diamond className="size-4 text-muted-foreground" />
                      Milestone
                    </h3>
                    <p className="mb-2 text-[11px] leading-relaxed text-muted-foreground">
                      Hybrid tasks must link to a milestone before entering
                      active work.
                    </p>
                    {canEdit ? (
                      <Select
                        value={card.milestoneId ?? "__none"}
                        onValueChange={(next) =>
                          saveCardField({
                            cardId: card.id,
                            milestoneId: next === "__none" ? null : next,
                          })
                        }
                      >
                        <SelectTrigger
                          aria-label="Milestone"
                          className="w-full"
                        >
                          <SelectValue placeholder="Choose a milestone" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">No milestone</SelectItem>
                          {milestones.map((milestone) => (
                            <SelectItem
                              key={milestone.id}
                              value={milestone.id}
                            >
                              {milestone.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-sm">
                        {milestones.find(
                          (milestone) => milestone.id === card.milestoneId,
                        )?.name ?? (
                          <span className="text-muted-foreground">
                            No milestone.
                          </span>
                        )}
                      </p>
                    )}
                  </section>
                )}

                <Collapsible
                  open={showMoreFields}
                  onOpenChange={setShowMoreFields}
                >
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ml-2 w-[calc(100%+1rem)] justify-start gap-2 text-muted-foreground"
                    >
                      <SlidersHorizontal className="size-4" />
                      More fields
                      <ChevronDown
                        className={cn(
                          "ml-auto size-3.5 transition-transform duration-150",
                          showMoreFields && "rotate-180",
                        )}
                      />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-7 pt-4">
                {customFields.length > 0 && (
                  <section>
                    <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold">
                      <SlidersHorizontal className="size-4 text-muted-foreground" />
                      Fields
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {customFields.map((field) => {
                        const value =
                          card.customFields.find(
                            (entry) => entry.fieldId === field.id,
                          )?.value ?? "";
                        return (
                          <div key={field.id} className="space-y-1.5">
                            <Label
                              htmlFor={`field-${field.id}`}
                              className="text-xs text-muted-foreground"
                            >
                              {field.name}
                            </Label>
                            {canEdit ? (
                              field.type === "SELECT" ? (
                                <Select
                                  value={value || "__none"}
                                  onValueChange={(next) =>
                                    saveCustomField(
                                      field.id,
                                      next === "__none" ? "" : next,
                                    )
                                  }
                                >
                                  <SelectTrigger
                                    id={`field-${field.id}`}
                                    className="h-8 w-full"
                                  >
                                    <SelectValue placeholder="Choose…" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="__none">None</SelectItem>
                                    {field.options.map((option) => (
                                      <SelectItem key={option} value={option}>
                                        {option}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Input
                                  id={`field-${field.id}`}
                                  type={
                                    field.type === "NUMBER" ? "number" : "text"
                                  }
                                  defaultValue={value}
                                  placeholder={
                                    field.type === "NUMBER" ? "0" : "Empty"
                                  }
                                  className="h-8"
                                  onBlur={(event) =>
                                    saveCustomField(
                                      field.id,
                                      event.currentTarget.value,
                                    )
                                  }
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.currentTarget.blur();
                                    }
                                  }}
                                />
                              )
                            ) : (
                              <p
                                id={`field-${field.id}`}
                                className="flex min-h-8 items-center rounded-lg border border-border/70 bg-muted/20 px-2.5 py-1 text-xs"
                              >
                                {value || (
                                  <span className="text-muted-foreground">
                                    —
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {definitionOfDone && (
                  <section>
                    <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold">
                      <ShieldCheck className="size-4 text-muted-foreground" />
                      Definition of Done
                    </h3>
                    <p className="whitespace-pre-wrap rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                      {definitionOfDone}
                    </p>
                  </section>
                )}

                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <MapPin className="size-4 text-muted-foreground" />
                      Location
                    </h3>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="xs"
                        className="gap-1 text-muted-foreground"
                        onClick={() => setLocationOpen(true)}
                      >
                        <MapPin className="size-3.5" />
                        Pick on map
                      </Button>
                    )}
                  </div>
                  {canEdit ? (
                    <div className="grid gap-2 sm:grid-cols-[1fr_120px_120px]">
                      <Input
                        value={locationName}
                        onChange={(event) =>
                          setLocationName(event.target.value)
                        }
                        onBlur={saveLocation}
                        placeholder="Location name"
                        aria-label="Location name"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={latitude}
                        onChange={(event) => setLatitude(event.target.value)}
                        onBlur={saveLocation}
                        placeholder="Latitude"
                        aria-label="Latitude"
                        inputMode="decimal"
                        className="h-8 text-xs tabular-nums"
                      />
                      <Input
                        value={longitude}
                        onChange={(event) => setLongitude(event.target.value)}
                        onBlur={saveLocation}
                        placeholder="Longitude"
                        aria-label="Longitude"
                        inputMode="decimal"
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                  ) : (
                    <p className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                      {locationName ||
                        (latitude && longitude
                          ? `${latitude}, ${longitude}`
                          : "No location set.")}
                    </p>
                  )}
                </section>

                <section id="card-relationships">
                  <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold">
                    <ListTree className="size-4 text-muted-foreground" />
                    Relationships
                  </h3>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-20 shrink-0 text-xs text-muted-foreground">
                        Epic
                      </span>
                      {canEdit ? (
                      <Popover open={epicOpen} onOpenChange={setEpicOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 max-w-full justify-start gap-1.5 px-2 text-xs font-normal"
                          >
                            <span className="truncate">
                              {card.parent?.title ?? "No parent card"}
                            </span>
                            <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-64 p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEpicOpen(false);
                              saveCardField({
                                cardId: card.id,
                                parentId: null,
                              });
                            }}
                            className={cn(
                              "flex w-full items-center rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                              !card.parentId && "bg-muted",
                            )}
                          >
                            No parent card
                          </button>
                          {allCards
                            .filter((entry) => entry.id !== card.id)
                            .slice(0, 100)
                            .map((entry) => (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={() => {
                                  setEpicOpen(false);
                                  saveCardField({
                                    cardId: card.id,
                                    parentId: entry.id,
                                  });
                                }}
                                className={cn(
                                  "flex w-full items-center rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                                  card.parentId === entry.id && "bg-muted",
                                )}
                              >
                                <span className="truncate">{entry.title}</span>
                              </button>
                            ))}
                        </PopoverContent>
                      </Popover>
                      ) : (
                        <span className="inline-flex h-7 max-w-full items-center rounded-md border border-border/70 bg-muted/20 px-2 text-xs">
                          <span className="truncate">
                            {card.parent?.title ?? "No parent card"}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-start gap-2">
                      <span className="w-20 shrink-0 pt-1 text-xs text-muted-foreground">
                        Blocked by
                      </span>
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        {details?.dependencies?.blockers.map((dependency) => (
                          <span
                            key={dependency.id}
                            className="inline-flex max-w-full items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2 py-0.5 text-[11px]"
                          >
                            <Link2 className="size-3 shrink-0 text-muted-foreground" />
                            <span className="truncate">
                              {dependency.blocker.title}
                            </span>
                            {canEdit && (
                              <button
                                type="button"
                                aria-label={`Remove blocker ${dependency.blocker.title}`}
                                onClick={() => removeDependency(dependency.id)}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <X className="size-3" />
                              </button>
                            )}
                          </span>
                        ))}
                        {!canEdit &&
                          (details?.dependencies?.blockers.length ?? 0) === 0 && (
                            <span className="text-[11px] text-muted-foreground">
                              None
                            </span>
                          )}
                        {canEdit && (
                        <Popover open={blockerOpen} onOpenChange={setBlockerOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              className="h-6 gap-1 px-1.5 text-[11px]"
                            >
                              <Plus className="size-3" />
                              Add blocker
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-64 p-1">
                            {allCards.filter(
                              (entry) =>
                                entry.id !== card.id &&
                                !details?.dependencies?.blockers.some(
                                  (dependency) =>
                                    dependency.blocker.id === entry.id,
                                ),
                            ).length === 0 ? (
                              <p className="px-2 py-2 text-xs text-muted-foreground">
                                No other cards available.
                              </p>
                            ) : (
                              allCards
                                .filter(
                                  (entry) =>
                                    entry.id !== card.id &&
                                    !details?.dependencies?.blockers.some(
                                      (dependency) =>
                                        dependency.blocker.id === entry.id,
                                    ),
                                )
                                .slice(0, 100)
                                .map((entry) => (
                                  <button
                                    key={entry.id}
                                    type="button"
                                    onClick={() => addDependency(entry.id)}
                                    className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                                  >
                                    <span className="truncate">
                                      {entry.title}
                                    </span>
                                  </button>
                                ))
                            )}
                          </PopoverContent>
                        </Popover>
                        )}
                      </div>
                    </div>

                    {details?.dependencies &&
                      details.dependencies.blocking.length > 0 && (
                        <div className="flex flex-wrap items-start gap-2">
                          <span className="w-20 shrink-0 pt-1 text-xs text-muted-foreground">
                            Blocking
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {details.dependencies.blocking.map((dependency) => (
                              <span
                                key={dependency.id}
                                className="inline-flex max-w-full items-center gap-1 rounded-full border border-border/70 px-2 py-0.5 text-[11px]"
                              >
                                <Link2 className="size-3 shrink-0 text-muted-foreground" />
                                <span className="truncate">
                                  {dependency.blocked.title}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                </section>
                  </CollapsibleContent>
                </Collapsible>

                {(card.checklists.length > 0 || (canEdit && addingChecklist)) && (
                <section id="card-checklists">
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
                    {canEdit && !addingChecklist && (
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

                  {canEdit && addingChecklist && (
                    <div className="mt-2 flex gap-1.5">
                      <Input
                        value={checklistTitle}
                        onChange={(event) => setChecklistTitle(event.target.value)}
                        placeholder="Checklist title"
                        maxLength={120}
                        autoFocus
                        className="h-8 text-xs"
                        onKeyDown={(event) => {
                          if (
                            event.nativeEvent.isComposing ||
                            event.keyCode === 229
                          ) {
                            return;
                          }
                          if (event.key === "Enter") {
                            event.preventDefault();
                            addChecklist();
                          }
                          if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            setAddingChecklist(false);
                            setChecklistTitle("");
                          }
                        }}
                      />
                      <Button
                        size="sm"
                        onClick={addChecklist}
                        disabled={pending || !checklistTitle.trim()}
                        aria-label="Add checklist"
                      >
                        Add
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setAddingChecklist(false);
                          setChecklistTitle("");
                        }}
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
                            {editingChecklistId === checklist.id ? (
                              <div
                                className="flex min-w-0 flex-1 items-center gap-1.5"
                                onBlur={(event) => {
                                  const next = event.relatedTarget as Node | null;
                                  if (
                                    next &&
                                    event.currentTarget.contains(next)
                                  ) {
                                    return;
                                  }
                                  if (document.hasFocus()) {
                                    saveChecklistTitle(checklist.id);
                                  }
                                }}
                              >
                                <Input
                                  value={checklistEditTitle}
                                  onChange={(event) =>
                                    setChecklistEditTitle(event.target.value)
                                  }
                                  placeholder="Checklist title"
                                  aria-label="Checklist title"
                                  aria-invalid={!checklistEditTitle.trim()}
                                  maxLength={120}
                                  autoFocus
                                  onFocus={(event) =>
                                    focusAtEnd(event.currentTarget)
                                  }
                                  className={cn(
                                    "h-8 min-w-0 flex-1 text-xs",
                                    !checklistEditTitle.trim() &&
                                      "border-destructive/70",
                                  )}
                                  onKeyDown={(event) => {
                                    if (
                                      event.nativeEvent.isComposing ||
                                      event.keyCode === 229
                                    ) {
                                      return;
                                    }
                                    if (event.key === "Enter") {
                                      event.preventDefault();
                                      saveChecklistTitle(checklist.id);
                                    }
                                    if (event.key === "Escape") {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      cancelChecklistEdit();
                                    }
                                  }}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="h-8 w-8 shrink-0"
                                  aria-label="Save checklist title"
                                  title="Save checklist title"
                                  onClick={() =>
                                    saveChecklistTitle(checklist.id)
                                  }
                                  disabled={!checklistEditTitle.trim()}
                                >
                                  <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="h-8 w-8 shrink-0"
                                  aria-label="Cancel checklist title edit"
                                  onClick={cancelChecklistEdit}
                                >
                                  <X className="size-4" />
                                </Button>
                              </div>
                            ) : (
                              <>
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium">
                                    {checklist.title}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {done} of {checklist.items.length} complete
                                  </p>
                                </div>
                                {canEdit && (
                                  <div className="flex shrink-0 items-center gap-0.5">
                                    <Button
                                      variant="ghost"
                                      size="icon-xs"
                                      className="size-7"
                                      aria-label={`Edit checklist ${checklist.title}`}
                                      onClick={() =>
                                        startChecklistEdit(
                                          checklist.id,
                                          checklist.title,
                                        )
                                      }
                                      disabled={pending}
                                    >
                                      <Pencil className="size-3.5 text-muted-foreground" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon-xs"
                                      className="size-7"
                                      aria-label="Delete checklist"
                                      onClick={() =>
                                        removeChecklist(checklist.id)
                                      }
                                      disabled={pending}
                                    >
                                      <Trash2 className="size-3.5 text-muted-foreground" />
                                    </Button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                          {editingChecklistId === checklist.id &&
                            !checklistEditTitle.trim() && (
                              <p
                                role="alert"
                                className="mt-1.5 text-[11px] font-medium text-destructive"
                              >
                                Checklist title is required.
                              </p>
                            )}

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
                              <div key={item.id}>
                                <div className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-muted/50">
                                  <Checkbox
                                    checked={item.done}
                                    onCheckedChange={(checked) => {
                                      if (canEdit) {
                                        toggleItem(item.id, checked === true);
                                      }
                                    }}
                                    disabled={!canEdit || pending}
                                    aria-label={item.content}
                                  />
                                  {editingItemId === item.id ? (
                                    <div
                                      className="flex min-w-0 flex-1 items-center gap-1"
                                      onBlur={(event) => {
                                        const next =
                                          event.relatedTarget as Node | null;
                                        if (
                                          next &&
                                          event.currentTarget.contains(next)
                                        ) {
                                          return;
                                        }
                                        if (document.hasFocus()) {
                                          saveItemContent(
                                            item.id,
                                            item.content,
                                          );
                                        }
                                      }}
                                    >
                                      <Input
                                        value={itemEditContent}
                                        onChange={(event) =>
                                          setItemEditContent(event.target.value)
                                        }
                                        aria-label="Checklist item text"
                                        aria-invalid={!itemEditContent.trim()}
                                        maxLength={300}
                                        autoFocus
                                        onFocus={(event) =>
                                          focusAtEnd(event.currentTarget)
                                        }
                                        className={cn(
                                          "h-8 min-w-0 flex-1 bg-background/70 text-xs",
                                          !itemEditContent.trim() &&
                                            "border-destructive/70",
                                        )}
                                        onKeyDown={(event) => {
                                          if (
                                            event.nativeEvent.isComposing ||
                                            event.keyCode === 229
                                          ) {
                                            return;
                                          }
                                          if (event.key === "Enter") {
                                            event.preventDefault();
                                            saveItemContent(
                                              item.id,
                                              item.content,
                                            );
                                          }
                                          if (event.key === "Escape") {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            cancelItemEdit();
                                          }
                                        }}
                                      />
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        className="h-8 w-8 shrink-0"
                                        aria-label="Save checklist item"
                                        title="Save checklist item"
                                        onClick={() =>
                                          saveItemContent(
                                            item.id,
                                            item.content,
                                          )
                                        }
                                        disabled={!itemEditContent.trim()}
                                      >
                                        <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        className="h-8 w-8 shrink-0"
                                        aria-label="Cancel checklist item edit"
                                        onClick={cancelItemEdit}
                                      >
                                        <X className="size-4" />
                                      </Button>
                                    </div>
                                  ) : (
                                    <>
                                      <span
                                        className={cn(
                                          "flex-1 text-sm",
                                          item.done &&
                                            "text-muted-foreground line-through",
                                        )}
                                      >
                                        {item.content}
                                      </span>
                                      {canEdit && (
                                        <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                          <Button
                                            variant="ghost"
                                            size="icon-xs"
                                            className="size-7"
                                            aria-label={`Edit item ${item.content}`}
                                            onClick={() =>
                                              startItemEdit(
                                                item.id,
                                                item.content,
                                              )
                                            }
                                            disabled={pending}
                                          >
                                            <Pencil className="size-3.5 text-muted-foreground" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon-xs"
                                            className="size-7"
                                            aria-label="Delete item"
                                            onClick={() => removeItem(item.id)}
                                            disabled={pending}
                                          >
                                            <X className="size-3.5 text-muted-foreground" />
                                          </Button>
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>
                                {editingItemId === item.id &&
                                  !itemEditContent.trim() && (
                                    <p
                                      role="alert"
                                      className="mt-1 pl-8 text-[11px] font-medium text-destructive"
                                    >
                                      Item text is required.
                                    </p>
                                  )}
                              </div>
                            ))}
                          </div>

                          {canEdit && (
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
                                  if (
                                    event.nativeEvent.isComposing ||
                                    event.keyCode === 229
                                  ) {
                                    return;
                                  }
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    addItem(checklist.id);
                                  }
                                  if (event.key === "Escape") {
                                    event.preventDefault();
                                    setItemDrafts((current) => ({
                                      ...current,
                                      [checklist.id]: "",
                                    }));
                                  }
                                }}
                                placeholder="Add an item…"
                                aria-label="Add checklist item"
                                maxLength={300}
                                className="h-8 bg-background/70 text-xs"
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => addItem(checklist.id)}
                                disabled={
                                  pending ||
                                  !(itemDrafts[checklist.id] ?? "").trim()
                                }
                                aria-label="Add item"
                              >
                                Add
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
                )}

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
                    {canEdit && (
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
                    )}
                  </div>

                  {attachments.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {attachments.map((attachment) => {
                        const isImage = attachment.mimeType.startsWith("image/");
                        const imageIndex = imageAttachments.findIndex(
                          (item) => item.id === attachment.id,
                        );
                        return (
                          <ContextMenu key={attachment.id}>
                            <ContextMenuTrigger asChild>
                          <div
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
                              {canEdit && isImage && (
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  className="size-7 shrink-0"
                                  aria-label={
                                    attachment.isCover
                                      ? "Remove cover"
                                      : "Set as cover"
                                  }
                                  aria-pressed={attachment.isCover}
                                  title={
                                    attachment.isCover
                                      ? "Remove cover"
                                      : "Set as cover"
                                  }
                                  disabled={coverBusy}
                                  onClick={() =>
                                    void makeCover(
                                      attachment.isCover ? null : attachment.id,
                                    )
                                  }
                                >
                                  <ImagePlus
                                    className={cn(
                                      "size-3.5",
                                      attachment.isCover
                                        ? "text-foreground"
                                        : "text-muted-foreground",
                                    )}
                                  />
                                </Button>
                              )}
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
                                  {canEdit && isImage && (
                                    <DropdownMenuItem
                                      disabled={coverBusy}
                                      onSelect={() =>
                                        void makeCover(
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
                                  {canEdit && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        variant="destructive"
                                        onSelect={() =>
                                          removeAttachment(attachment.id)
                                        }
                                      >
                                        <Trash2 className="size-4" />
                                        Delete
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                            </ContextMenuTrigger>
                            <ContextMenuContent className="w-48">
                              <ContextMenuItem
                                onSelect={() => {
                                  if (isImage) setLightboxIndex(imageIndex);
                                  else
                                    window.open(
                                      `/api/files/${attachment.id}`,
                                      "_blank",
                                    );
                                }}
                              >
                                <Eye className="size-4" />
                                {isImage ? "Preview" : "Open"}
                              </ContextMenuItem>
                              {canEdit && isImage && (
                                <ContextMenuItem
                                  disabled={coverBusy}
                                  onSelect={() =>
                                    void makeCover(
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
                                </ContextMenuItem>
                              )}
                              <ContextMenuItem asChild>
                                <a
                                  href={`/api/files/${attachment.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <Download className="size-4" />
                                  Download
                                </a>
                              </ContextMenuItem>
                              {canEdit && (
                                <>
                                  <ContextMenuSeparator />
                                  <ContextMenuItem
                                    variant="destructive"
                                    onSelect={() =>
                                      removeAttachment(attachment.id)
                                    }
                                  >
                                    <Trash2 className="size-4" />
                                    Delete
                                  </ContextMenuItem>
                                </>
                              )}
                            </ContextMenuContent>
                          </ContextMenu>
                        );
                      })}
                    </div>
                  )}

                  {canEdit && (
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
                  )}
                </section>
                </div>
              </div>
              <aside
                id="card-comments-panel"
                className="border-t border-border/70 bg-muted/10 lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l"
              >
                <div className="space-y-5 px-4 py-5 sm:px-5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="size-4 text-muted-foreground" />
                    <h3 className="text-[13px] font-semibold">
                      Comments &amp; activity
                    </h3>
                    {(details?.comments.length ?? card._count.comments) > 0 && (
                      <span className="text-[11px] font-normal text-muted-foreground">
                        {details?.comments.length ?? card._count.comments}
                      </span>
                    )}
                  </div>

                  {canComment && (
                  <div className="mt-3 space-y-2">
                    <Textarea
                      value={commentBody}
                      onChange={(event) => setCommentBody(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault();
                          submitComment();
                        }
                      }}
                      placeholder="Write a comment… Use @ to mention a member."
                      rows={2}
                      maxLength={5000}
                      className="min-h-16 w-full resize-y border-border/70 bg-muted/20 text-sm"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <Popover open={mentionOpen} onOpenChange={setMentionOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label="Mention a member"
                          >
                            @
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-56 p-1">
                          {members.map((member) => (
                            <button
                              key={member.userId}
                              type="button"
                              onClick={() => insertMention(member.user.name ?? "")}
                              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted"
                            >
                              <UserAvatar
                                name={member.user.name}
                                image={member.user.image}
                                size="sm"
                                className="rounded-full"
                              />
                              <span className="truncate">
                                {member.user.name ?? "Member"}
                              </span>
                            </button>
                          ))}
                        </PopoverContent>
                      </Popover>
                      <Button
                        type="button"
                        size="sm"
                        className="gap-1.5"
                        aria-label="Post comment"
                        onClick={submitComment}
                        disabled={pending || !commentBody.trim()}
                      >
                        {pending ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Send className="size-3.5" />
                        )}
                        Post
                      </Button>
                    </div>
                  </div>
                  )}

                  {detailsLoading && !details && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" />
                      Loading comments…
                    </p>
                  )}

                  {details && details.comments.length > 0 && (
                    <div className="mt-3 space-y-4">
                      {details.comments.map((comment) => {
                        const canDelete =
                          canComment &&
                          (comment.author.id === currentUser.id ||
                            members.some(
                              (member) =>
                                member.userId === currentUser.id &&
                                member.role !== "MEMBER",
                            ));
                        return (
                          <div key={comment.id} className="flex gap-2.5">
                            <UserAvatar
                              name={comment.author.name}
                              image={comment.author.image}
                              size="default"
                              className="size-7 shrink-0 rounded-full"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-semibold">
                                  {comment.author.name ?? "Member"}
                                </span>
                                <span className="shrink-0 text-[11px] text-muted-foreground">
                                  {formatDistanceToNow(
                                    new Date(comment.createdAt),
                                    { addSuffix: true },
                                  )}
                                </span>
                                {canDelete && (
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    className="ml-auto"
                                    aria-label="Delete comment"
                                    onClick={() => removeComment(comment.id)}
                                    disabled={pending}
                                  >
                                    <Trash2 className="size-3 text-muted-foreground" />
                                  </Button>
                                )}
                              </div>
                              <p className="mt-0.5 text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {comment.body}
                              </p>
                              {comment.mentions.length > 0 && (
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                  Mentioned{" "}
                                  {comment.mentions
                                    .map((mention) => mention.user.name)
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                            </div>
                          </div>
                            
                        );
                      })}
                    </div>
                  )}

                  {details && details.activity.length > 0 && (
                    <div className="mt-5 border-t border-border/60 pt-4">
                      <h3 className="text-[13px] font-semibold">Activity</h3>
                      <ul className="mt-2 space-y-2">
                        {details.activity.slice(0, 8).map((event) => (
                          <li
                            key={event.id}
                            className="flex items-start gap-2 text-xs text-muted-foreground"
                          >
                            <UserAvatar
                              name={event.actor?.name ?? "System"}
                              image={event.actor?.image ?? null}
                              size="sm"
                              className="mt-0.5 shrink-0 rounded-full"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="font-medium text-foreground">
                                {event.actor?.name ?? "Someone"}
                              </span>{" "}
                              {event.summary.replace(
                                /^Updated /,
                                "updated ",
                              ).replace(/^Created /, "created ").replace(/^Deleted /, "deleted ").replace(/^Completed /, "completed ").replace(/^Reopened /, "reopened ").replace(/^Archived /, "archived ").replace(/^Restored /, "restored ").replace(/^Commented /, "commented ").replace(/^Deleted a comment /, "deleted a comment ")}
                            </span>
                            <span className="shrink-0 text-[11px]">
                              {formatDistanceToNow(new Date(event.createdAt), {
                                addSuffix: true,
                              })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        </DialogContent>
      </Dialog>


      {locationOpen && (
        <LocationPickerDialog
          open
          onOpenChange={setLocationOpen}
          initialName={locationName}
          initialLatitude={numericCoordinate(latitude)}
          initialLongitude={numericCoordinate(longitude)}
          onApply={({ name, latitude: lat, longitude: lng }) => {
            setLocationName(name);
            setLatitude(lat === null ? "" : String(lat));
            setLongitude(lng === null ? "" : String(lng));
            saveCardField({
              cardId: card.id,
              locationName: name || null,
              latitude: lat,
              longitude: lng,
            });
          }}
        />
      )}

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

      {lightboxIndex >= 0 && (
        <Lightbox
          open
          index={lightboxIndex}
          close={() => setLightboxIndex(-1)}
          slides={imageAttachments.map((attachment) => ({
            src: `/api/files/${attachment.id}`,
            alt: attachment.fileName,
          }))}
        />
      )}
    </>
  );
}
