"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardVisibility, Role } from "@prisma/client";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  CheckSquare,
  Download,
  Filter,
  Flag,
  FolderKanban,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  MoreHorizontal,
  Palette,
  Pencil,
  Rocket,
  Search,
  Send,
  Settings2,
  Share2,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  Upload,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { AvatarGroup } from "@/components/ui/avatar";
import { UserAvatar } from "@/components/user-avatar";
import type { BoardWorkflow } from "@/lib/workflow";
import { BoardLogo } from "@/features/boards/components/board-logo";
import { ViewSwitcherDropdown } from "@/features/boards/components/view-switcher";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ArchivedListsDialog } from "@/features/boards/components/archived-lists-dialog";
import { ArchivedCardsDialog } from "@/features/boards/components/archived-cards-dialog";
import { BoardExportDialog } from "@/features/boards/components/board-export-dialog";
import { BoardPreferencesDialog } from "@/features/boards/components/board-preferences-dialog";
import { BoardVisibilityDialog } from "@/features/boards/components/board-visibility-dialog";
import { visibilityMeta } from "@/features/boards/components/board-visibility-select";
import { methodologyProfile } from "@/lib/methodology";
import { toggleBoardStar, updateBoard } from "@/features/boards/actions";
import { ManageCustomFieldsDialog } from "@/features/boards/components/custom-fields-dialog";

const BoardFlowDialog = dynamic(() =>
  import("@/features/boards/components/board-flow-dialog").then(
    (module) => module.BoardFlowDialog,
  ),
);
const BoardShareDialog = dynamic(() =>
  import("@/features/boards/components/board-share-dialog").then(
    (module) => module.BoardShareDialog,
  ),
);
const BoardStepTypesDialog = dynamic(() =>
  import("@/features/step-types/components/step-types-dialog").then(
    (module) => module.BoardStepTypesDialog,
  ),
);
const BoardTelegramDialog = dynamic(() =>
  import("@/features/integrations/components/telegram-settings").then(
    (module) => module.BoardTelegramDialog,
  ),
);
const InviteDialog = dynamic(() =>
  import("@/features/workspaces/components/invite-dialog").then(
    (module) => module.InviteDialog,
  ),
);
const TrelloImportDialog = dynamic(() =>
  import("@/features/boards/components/trello-import-dialog").then(
    (module) => module.TrelloImportDialog,
  ),
);
const BoardCoverDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.BoardCoverDialog,
  ),
);
const BoardLogoDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.BoardLogoDialog,
  ),
);
const BoardMethodologyDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.BoardMethodologyDialog,
  ),
);
const ManageLabelsDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.ManageLabelsDialog,
  ),
);
const ArchiveBoardDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.ArchiveBoardDialog,
  ),
);
const DeleteBoardDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.DeleteBoardDialog,
  ),
);
import {
  activeFilterCount,
  applyFilters,
  type BoardCard,
  type BoardFilters,
  type BoardLabel,
  type BoardMember,
  type BoardSprint,
  type BoardStepType,
  type BoardViewMode,
  type PresenceUser,
} from "@/features/boards/types";
import { PRIORITY_OPTIONS } from "@/lib/priorities";
import { cn } from "@/lib/utils";

type ArchivedList = {
  id: string;
  title: string;
  color: string | null;
  archivedAt: Date | string | null;
  _count: { cards: number };
};

type ArchivedCard = {
  id: string;
  title: string;
  archivedAt: Date | string | null;
  list: { title: string; archivedAt: Date | string | null };
};

type HeaderBoard = {
  id: string;
  name: string;
  coverType: "GRADIENT" | "IMAGE";
  coverPreset: string;
  coverImagePath: string | null;
  logoImagePath: string | null;
  methodology: string;
  definitionOfDone: string | null;
  visibility: BoardVisibility;
  defaultView: string | null;
  showCompletedByDefault: boolean;
  useCoverBackground: boolean;
  createdById: string | null;
  labels: BoardLabel[];
  stepTypes: BoardStepType[];
  lists: Array<{ id: string; title: string; color: string | null }>;
  sprints: BoardSprint[];
  customFields: Array<{
    id: string;
    name: string;
    type: "TEXT" | "NUMBER" | "SELECT";
    options: string[];
  }>;
  stars: Array<{ boardId: string }>;
  workspace: {
    id: string;
    name: string;
    color: string;
    membersCanInvite: boolean;
    membersCanCreateBoards: boolean;
    members: BoardMember[];
  };
};

export const BoardHeader = memo(function BoardHeader({
  board,
  workflow,
  role,
  view,
  canEdit = true,
  canManage: canManageProp,
  canInvite: canInviteProp,
  isGuest = false,
  currentUser,
  presence,
  cards,
  workspaceBoards,
  filters,
  onFiltersChange,
  onOpenCard,
  selecting,
  onToggleSelecting,
  showSelection = true,
  archivedLists,
  archivedCards,
}: {
  board: HeaderBoard;
  workflow: BoardWorkflow;
  role: Role;
  view: BoardViewMode;
  canEdit?: boolean;
  canManage?: boolean;
  canInvite?: boolean;
  isGuest?: boolean;
  currentUser: PresenceUser;
  presence: PresenceUser[];
  cards: BoardCard[];
  workspaceBoards: Array<{ id: string; name: string }>;
  filters: BoardFilters;
  onFiltersChange: (filters: BoardFilters) => void;
  onOpenCard: (cardId: string) => void;
  selecting: boolean;
  onToggleSelecting: () => void;
  showSelection?: boolean;
  archivedLists: ArchivedList[];
  archivedCards: ArchivedCard[];
}) {
  const router = useRouter();
  const [starPending, startStarTransition] = useTransition();
  const [starred, setStarred] = useState(board.stars.length > 0);
  const [shareOpen, setShareOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(board.name);
  const [renamePending, startRenameTransition] = useTransition();
  const renameLock = useRef(false);
  const cancelRename = useRef(false);
  const renameFromMenu = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const [logoOpen, setLogoOpen] = useState(false);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [stepTypesOpen, setStepTypesOpen] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [archivedListsOpen, setArchivedListsOpen] = useState(false);
  const [archivedCardsOpen, setArchivedCardsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);

  useEffect(() => {
    if (!renaming) return;
    const frame = requestAnimationFrame(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [renaming]);

  const canManageBoard =
    canManageProp ??
    (role === "OWNER" ||
      role === "ADMIN" ||
      (board.visibility === "PRIVATE" && board.createdById === currentUser.id));
  const visibility = visibilityMeta(board.visibility);
  const VisibilityIcon = visibility.icon;
  const profile = methodologyProfile(board.methodology);
  const inviteAllowed =
    canInviteProp ?? (role !== "MEMBER" || board.workspace.membersCanInvite);
  const canCreateBoard =
    !isGuest &&
    (role !== "MEMBER" || board.workspace.membersCanCreateBoards);
  const onlineIds = useMemo(
    () => new Set(presence.map((member) => member.id)),
    [presence],
  );
  const members = board.workspace.members;
  const shownMembers = members.slice(0, 3);
  const extraMembers = members.length - shownMembers.length;
  const filterCount = activeFilterCount(filters);

  function beginRename() {
    if (!canManageBoard || renamePending) return;
    renameLock.current = false;
    cancelRename.current = false;
    setNameDraft(board.name);
    setRenaming(true);
  }

  function dismissRename() {
    cancelRename.current = true;
    setRenaming(false);
    setNameDraft(board.name);
  }

  function saveName() {
    if (!renaming || renamePending || renameLock.current) return;
    if (cancelRename.current) {
      cancelRename.current = false;
      return;
    }

    const next = nameDraft.trim();
    if (!next) {
      setNameDraft(board.name);
      setRenaming(false);
      toast.error("Board name cannot be empty.");
      return;
    }
    if (next === board.name) {
      setRenaming(false);
      return;
    }

    renameLock.current = true;
    startRenameTransition(async () => {
      const result = await updateBoard({ boardId: board.id, name: next });
      renameLock.current = false;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setRenaming(false);
      toast.success("Board renamed.");
      router.refresh();
    });
  }

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/share/${board.id}`,
      );
      toast.success("Public link copied.");
    } catch {
      toast.error("Could not copy the public link.");
    }
  }

  function goBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(isGuest ? "/boards" : `/w/${board.workspace.id}`);
  }

  function toggleStar() {
    const next = !starred;
    setStarred(next);
    startStarTransition(async () => {
      const result = await toggleBoardStar(board.id);
      if (!result.ok) {
        setStarred(!next);
        toast.error(result.error);
        return;
      }
      setStarred(result.data.starred);
      router.refresh();
    });
  }

  return (
    <header className="px-4 sm:px-6">
      <div className="flex h-14 items-center gap-2.5 sm:h-[60px]">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={goBack}
                aria-label="Go back"
              >
                <ArrowLeft className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Go back</TooltipContent>
          </Tooltip>
          {canManageBoard ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setLogoOpen(true)}
                  aria-label="Change board logo"
                  className="shrink-0 rounded-lg transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <BoardLogo board={board} className="size-8 sm:size-9" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Change board logo</TooltipContent>
            </Tooltip>
          ) : (
            <BoardLogo board={board} className="size-8 sm:size-9" />
          )}
            {renaming ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  ref={nameInputRef}
                  id="board-name-inline"
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      saveName();
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      dismissRename();
                    }
                  }}
                  onBlur={saveName}
                  maxLength={80}
                  autoFocus
                  aria-label="Board name"
                  className="h-8 w-full min-w-0 max-w-[420px] rounded-md border border-input bg-background px-2.5 text-lg font-semibold tracking-tight text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground/40 sm:text-xl"
                />
                {renamePending && (
                  <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
                )}
              </div>
            ) : (
              <>
                <h1 className="min-w-0 truncate text-lg font-semibold tracking-tight sm:text-xl">
                  {board.name}
                </h1>
                {canManageBoard && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="hidden shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex"
                        onClick={beginRename}
                        aria-label="Rename board"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Rename board</TooltipContent>
                  </Tooltip>
                )}
                {canManageBoard ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="hidden shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex"
                        onClick={() => setVisibilityOpen(true)}
                        aria-label={`Board visibility: ${visibility.label}. Change visibility`}
                      >
                        <VisibilityIcon className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      Visibility: {visibility.label}
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        tabIndex={0}
                        aria-label={`Visibility: ${visibility.label}`}
                        className="hidden shrink-0 cursor-default items-center rounded-md text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex"
                      >
                        <VisibilityIcon
                          className="size-4"
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          Visibility: {visibility.label}
                        </span>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      Visibility: {visibility.label}
                    </TooltipContent>
                  </Tooltip>
                )}
              </>
            )}
          {!renaming && (
            <ViewSwitcherDropdown
              boardId={board.id}
              active={view}
              methodology={board.methodology}
            />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <AvatarGroup className="mr-1 hidden -space-x-1.5 md:flex">
            {shownMembers.map((member) => {
              const online = onlineIds.has(member.user.id);
              return (
                <Tooltip key={member.id}>
                  <TooltipTrigger asChild>
                    <span
                      role="img"
                      tabIndex={0}
                      aria-label={`${member.user.name ?? "Member"}${online ? ", online" : ", offline"}`}
                      className="relative inline-block rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <UserAvatar
                        name={member.user.name}
                        image={member.user.image}
                        size="default"
                        online={online}
                        className="size-[26px] ring-2 ring-background"
                      />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {member.user.name ?? "Member"}
                    {online ? " · online" : ""} ·{" "}
                    {member.role.toLowerCase()}
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {extraMembers > 0 && (
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="grid size-[26px] place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-2 ring-background transition-colors hover:bg-muted/80 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        aria-label={`View ${extraMembers} more members`}
                      >
                        +{extraMembers}
                      </button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent>
                    View {extraMembers} more{" "}
                    {extraMembers === 1 ? "member" : "members"}
                  </TooltipContent>
                </Tooltip>
                <PopoverContent align="end" className="w-64">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Workspace members
                  </p>
                  <div className="space-y-2">
                    {members.map((member) => {
                      const online = onlineIds.has(member.user.id);
                      return (
                        <div
                          key={member.id}
                          className="flex items-center gap-2 text-sm"
                        >
                          <UserAvatar
                            name={member.user.name}
                            image={member.user.image}
                            size="sm"
                            online={online}
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {member.user.name}
                            <span className="sr-only">
                              {online ? " online" : " offline"}
                            </span>
                          </span>
                          <span className="text-[11px] capitalize text-muted-foreground">
                            {member.role.toLowerCase()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </AvatarGroup>

          {!renaming && (
            <Tooltip disableHoverableContent>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground hover:bg-muted hover:text-amber-500"
                  onClick={toggleStar}
                  aria-label={starred ? "Unstar board" : "Star board"}
                  aria-pressed={starred}
                >
                  {starPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Star
                      className={cn(
                        "size-4.5 transition-colors",
                        starred && "fill-amber-400 text-amber-400",
                      )}
                    />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {starred ? "Unstar board" : "Star board"}
              </TooltipContent>
            </Tooltip>
          )}

          <span
            aria-hidden
            className="mx-0.5 hidden h-5 w-px shrink-0 bg-border/70 md:block"
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setSearchOpen(true)}
                aria-label="Search this board"
              >
                <Search className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Search this board</TooltipContent>
          </Tooltip>

          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <Tooltip disableHoverableContent>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    className="relative hidden h-8 gap-1.5 px-2 text-muted-foreground hover:bg-muted hover:text-foreground md:inline-flex"
                    aria-label={
                      filterCount > 0
                        ? `Filter cards, ${filterCount} active`
                        : "Filter cards"
                    }
                  >
                    <Filter className="size-4" />
                    <span className="hidden xl:inline">Filter</span>
                    {filterCount > 0 && (
                      <span className="grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground">
                        {filterCount}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>
                {filterCount > 0
                  ? `Filter cards · ${filterCount} active`
                  : "Filter cards"}
              </TooltipContent>
            </Tooltip>
            <PopoverContent
              align="end"
              className="max-h-[calc(100dvh-5rem)] w-[min(760px,calc(100vw-1.5rem))] gap-0 overflow-y-auto p-0 scrollbar-none"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">Filters</p>
                  <p className="text-xs text-muted-foreground">
                    Showing {applyFilters(cards, filters).length} of {cards.length}{" "}
                    {cards.length === 1 ? "card" : "cards"}
                  </p>
                </div>
                {filterCount > 0 && (
                  <Button
                    variant="ghost"
                    size="xs"
                    className="gap-1"
                    onClick={() =>
                      onFiltersChange({
                        ...filters,
                        labelIds: [],
                        memberIds: [],
                        listIds: [],
                        priorities: [],
                        sprint: "all",
                        due: "any",
                        completed: "all",
                      })
                    }
                  >
                    <X className="size-3" />
                    Clear all
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 border-b border-border/60 px-4 py-2.5">
                <Button
                  type="button"
                  size="xs"
                  variant={
                    filters.memberIds.includes(currentUser.id)
                      ? "default"
                      : "outline"
                  }
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      memberIds: filters.memberIds.includes(currentUser.id)
                        ? filters.memberIds.filter(
                            (id) => id !== currentUser.id,
                          )
                        : [...filters.memberIds, currentUser.id],
                    })
                  }
                >
                  Assigned to me
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={filters.due === "overdue" ? "default" : "outline"}
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      due: filters.due === "overdue" ? "any" : "overdue",
                    })
                  }
                >
                  Overdue
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={
                    filters.priorities.includes("HIGH") ||
                    filters.priorities.includes("URGENT")
                      ? "default"
                      : "outline"
                  }
                  onClick={() => {
                    const hasHigh =
                      filters.priorities.includes("HIGH") ||
                      filters.priorities.includes("URGENT");
                    onFiltersChange({
                      ...filters,
                      priorities: hasHigh
                        ? filters.priorities.filter(
                            (value) => value !== "HIGH" && value !== "URGENT",
                          )
                        : Array.from(
                            new Set([...filters.priorities, "HIGH", "URGENT"]),
                          ),
                    });
                  }}
                >
                  High priority
                </Button>
              </div>

              <div className="grid gap-5 p-4 sm:grid-cols-2">
                <div className="space-y-5">
                  <FilterSection title="Labels" icon={Tag}>
                    {board.labels.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No labels</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                        {board.labels.map((label) => (
                          <label
                            key={label.id}
                            className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm transition-colors hover:bg-muted/60"
                          >
                            <Checkbox
                              checked={filters.labelIds.includes(label.id)}
                              onCheckedChange={(checked) =>
                                onFiltersChange({
                                  ...filters,
                                  labelIds: checked
                                    ? [...filters.labelIds, label.id]
                                    : filters.labelIds.filter(
                                        (id) => id !== label.id,
                                      ),
                                })
                              }
                              aria-label={`Filter by ${label.name}`}
                            />
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: label.color }}
                            />
                            <span className="truncate">{label.name}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </FilterSection>

                  <FilterSection title="Lists" icon={Layers}>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      {board.lists.map((list) => (
                        <label
                          key={list.id}
                          className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm transition-colors hover:bg-muted/60"
                        >
                          <Checkbox
                            checked={filters.listIds.includes(list.id)}
                            onCheckedChange={(checked) =>
                              onFiltersChange({
                                ...filters,
                                listIds: checked
                                  ? [...filters.listIds, list.id]
                                  : filters.listIds.filter(
                                      (id) => id !== list.id,
                                    ),
                              })
                            }
                            aria-label={`Filter by list ${list.title}`}
                          />
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: list.color ?? "var(--muted-foreground)",
                            }}
                          />
                          <span className="truncate">{list.title}</span>
                        </label>
                      ))}
                    </div>
                  </FilterSection>
                </div>

                <div className="space-y-5">
                  <FilterSection title="Members" icon={Users}>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      {members.map((member) => (
                        <label
                          key={member.id}
                          className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm transition-colors hover:bg-muted/60"
                        >
                          <Checkbox
                            checked={filters.memberIds.includes(member.user.id)}
                            onCheckedChange={(checked) =>
                              onFiltersChange({
                                ...filters,
                                memberIds: checked
                                  ? [...filters.memberIds, member.user.id]
                                  : filters.memberIds.filter(
                                      (id) => id !== member.user.id,
                                    ),
                              })
                            }
                            aria-label={`Filter by ${member.user.id === currentUser.id ? "You" : member.user.name}`}
                          />
                          <UserAvatar
                            name={member.user.name}
                            image={member.user.image}
                            size="sm"
                          />
                          <span className="truncate">
                            {member.user.id === currentUser.id
                              ? "You"
                              : member.user.name}
                          </span>
                        </label>
                      ))}
                    </div>
                  </FilterSection>

                  <FilterSection title="Priority" icon={Flag}>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      {PRIORITY_OPTIONS.map((priority) => (
                        <label
                          key={priority.value}
                          className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm transition-colors hover:bg-muted/60"
                        >
                          <Checkbox
                            checked={filters.priorities.includes(priority.value)}
                            onCheckedChange={(checked) =>
                              onFiltersChange({
                                ...filters,
                                priorities: checked
                                  ? [...filters.priorities, priority.value]
                                  : filters.priorities.filter(
                                      (value) => value !== priority.value,
                                    ),
                              })
                            }
                            aria-label={`Filter by ${priority.label}`}
                          />
                          <span
                            className={cn(
                              "size-2.5 shrink-0 rounded-full",
                              priority.dot,
                            )}
                          />
                          <span className="truncate">{priority.label}</span>
                        </label>
                      ))}
                    </div>
                  </FilterSection>

                  {profile.features.sprints && (
                    <FilterSection title="Sprint" icon={Rocket}>
                      <Select
                        value={filters.sprint}
                        onValueChange={(value) =>
                          onFiltersChange({ ...filters, sprint: value })
                        }
                      >
                        <SelectTrigger
                          size="sm"
                          className="w-full"
                          aria-label="Filter by sprint"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All cards</SelectItem>
                          <SelectItem value="backlog">Backlog</SelectItem>
                          {board.sprints
                            .filter((sprint) => sprint.status !== "COMPLETED")
                            .map((sprint) => (
                              <SelectItem key={sprint.id} value={sprint.id}>
                                {sprint.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </FilterSection>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FilterSection title="Due date" icon={CheckCircle2}>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ["any", "Any"],
                            ["overdue", "Overdue"],
                            ["week", "Next 7 days"],
                          ] as const
                        ).map(([value, label]) => (
                          <Button
                            key={value}
                            size="xs"
                            variant={
                              filters.due === value ? "default" : "outline"
                            }
                            onClick={() =>
                              onFiltersChange({ ...filters, due: value })
                            }
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    </FilterSection>

                    <FilterSection title="Status" icon={CheckCircle2}>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ["all", "All"],
                            ["open", "Open"],
                            ["done", "Completed"],
                          ] as const
                        ).map(([value, label]) => (
                          <Button
                            key={value}
                            size="xs"
                            variant={
                              filters.completed === value
                                ? "default"
                                : "outline"
                            }
                            onClick={() =>
                              onFiltersChange({ ...filters, completed: value })
                            }
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    </FilterSection>
                  </div>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          {inviteAllowed && (
            <Tooltip disableHoverableContent>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={() => setShareOpen(true)}
                  className="h-8 shrink-0 gap-1.5 px-2.5"
                  aria-label="Share board"
                >
                  <Share2 className="size-4" />
                  <span className="hidden xl:inline">Share</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Share board</TooltipContent>
            </Tooltip>
          )}

          <DropdownMenu>
            <Tooltip disableHoverableContent>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Board menu"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>Board menu</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="end"
              className="w-60"
              onCloseAutoFocus={(event) => {
                if (!renameFromMenu.current) return;
                renameFromMenu.current = false;
                event.preventDefault();
              }}
            >
              <DropdownMenuLabel>Board</DropdownMenuLabel>
              {workspaceBoards.length > 0 && (
                <DropdownMenuItem onSelect={() => setSwitchOpen(true)}>
                  <ArrowRightLeft className="size-4" />
                  Switch board
                </DropdownMenuItem>
              )}
              {!isGuest && (
                <DropdownMenuItem asChild>
                  <Link href={`/w/${board.workspace.id}`}>
                    <FolderKanban className="size-4" />
                    <span className="min-w-0 flex-1 truncate">
                      Go to {board.workspace.name}
                    </span>
                  </Link>
                </DropdownMenuItem>
              )}
              {showSelection && canEdit && (
                <DropdownMenuItem onSelect={onToggleSelecting}>
                  <CheckSquare className="size-4" />
                  {selecting ? "Exit selection" : "Select cards"}
                </DropdownMenuItem>
              )}

              {canEdit && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Customize</DropdownMenuLabel>
                  {canManageBoard && (
                    <>
                      <DropdownMenuItem
                        onSelect={() => {
                          renameFromMenu.current = true;
                          beginRename();
                        }}
                      >
                        <Pencil className="size-4" />
                        Rename board
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setCoverOpen(true)}>
                        <Palette className="size-4" />
                        Change board background
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setLogoOpen(true)}>
                        <ImagePlus className="size-4" />
                        Change board logo
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuItem onSelect={() => setLabelsOpen(true)}>
                    <Tag className="size-4" />
                    Manage labels
                  </DropdownMenuItem>
                  {canManageBoard && (
                    <>
                      <DropdownMenuItem onSelect={() => setFieldsOpen(true)}>
                        <SlidersHorizontal className="size-4" />
                        Manage fields
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setMethodologyOpen(true)}
                      >
                        <Workflow className="size-4" />
                        Methodology &amp; DoD
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setFlowOpen(true)}>
                        <Workflow className="size-4" />
                        Board flow
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setStepTypesOpen(true)}>
                        <Layers className="size-4" />
                        Step types
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setVisibilityOpen(true)}
                      >
                        <VisibilityIcon className="size-4" />
                        Visibility
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setPreferencesOpen(true)}
                      >
                        <Settings2 className="size-4" />
                        Preferences
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}

              <DropdownMenuSeparator />
              <DropdownMenuLabel>Alerts &amp; data</DropdownMenuLabel>
              {canEdit && !isGuest && (
                <DropdownMenuItem onSelect={() => setTelegramOpen(true)}>
                  <Send className="size-4" />
                  Telegram alerts
                </DropdownMenuItem>
              )}
              {board.visibility === "PUBLIC" && (
                <DropdownMenuItem onSelect={copyPublicLink}>
                  <Link2 className="size-4" />
                  Copy public link
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setExportOpen(true)}>
                <Download className="size-4" />
                Export board
              </DropdownMenuItem>
              {canCreateBoard && (
                <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                  <Upload className="size-4" />
                  Import from Trello
                </DropdownMenuItem>
              )}

              {canEdit && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Archive</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => setArchivedCardsOpen(true)}>
                    <Archive className="size-4" />
                    Archived cards
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setArchivedListsOpen(true)}>
                    <ArchiveRestore className="size-4" />
                    Archived lists
                  </DropdownMenuItem>
                  {canManageBoard && (
                    <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
                      <Archive className="size-4" />
                      Archive board
                    </DropdownMenuItem>
                  )}
                </>
              )}

              {canManageBoard && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="size-4" />
                    Delete board
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {shareOpen && (
        <BoardShareDialog
          boardId={board.id}
          boardName={board.name}
          workspaceId={board.workspace.id}
          workspaceName={board.workspace.name}
          visibility={board.visibility}
          canChangeVisibility={role === "ADMIN" || role === "OWNER"}
          open
          onOpenChange={setShareOpen}
          onInviteToWorkspace={() => {
            setShareOpen(false);
            window.setTimeout(() => setInviteOpen(true), 250);
          }}
          onChangeVisibility={() => {
            setShareOpen(false);
            window.setTimeout(() => setVisibilityOpen(true), 250);
          }}
        />
      )}
      {inviteOpen && (
        <InviteDialog
          workspaceId={board.workspace.id}
          workspaceName={board.workspace.name}
          open
          onOpenChange={setInviteOpen}
          canInviteAdmins={role !== "MEMBER"}
        />
      )}
      {coverOpen && (
        <BoardCoverDialog
          boardId={board.id}
          coverPreset={board.coverPreset}
          open
          onOpenChange={setCoverOpen}
        />
      )}
      {logoOpen && (
        <BoardLogoDialog
          boardId={board.id}
          boardName={board.name}
          coverPreset={board.coverPreset}
          logoImagePath={board.logoImagePath}
          open
          onOpenChange={setLogoOpen}
        />
      )}
      {telegramOpen && (
        <BoardTelegramDialog
          boardId={board.id}
          boardName={board.name}
          open
          onOpenChange={setTelegramOpen}
        />
      )}
      {labelsOpen && (
        <ManageLabelsDialog
          boardId={board.id}
          labels={board.labels}
          open
          onOpenChange={setLabelsOpen}
        />
      )}
      {fieldsOpen && (
        <ManageCustomFieldsDialog
          boardId={board.id}
          fields={board.customFields}
          open
          onOpenChange={setFieldsOpen}
        />
      )}
      {methodologyOpen && (
        <BoardMethodologyDialog
          boardId={board.id}
          methodology={board.methodology}
          definitionOfDone={board.definitionOfDone}
          open
          onOpenChange={setMethodologyOpen}
        />
      )}
      {flowOpen && (
        <BoardFlowDialog
          boardId={board.id}
          lists={board.lists.map((list) => ({
            id: list.id,
            title: list.title,
            color: list.color,
          }))}
          labels={board.labels}
          stepTypes={board.stepTypes}
          workflow={workflow}
          open
          onOpenChange={setFlowOpen}
        />
      )}
      {stepTypesOpen && (
        <BoardStepTypesDialog
          boardId={board.id}
          stepTypes={board.stepTypes}
          open
          onOpenChange={setStepTypesOpen}
        />
      )}
      {visibilityOpen && (
        <BoardVisibilityDialog
          boardId={board.id}
          visibility={board.visibility}
          workspaceName={board.workspace.name}
          open
          onOpenChange={setVisibilityOpen}
        />
      )}
      {preferencesOpen && (
        <BoardPreferencesDialog
          boardId={board.id}
          methodology={board.methodology}
          defaultView={board.defaultView}
          showCompletedByDefault={board.showCompletedByDefault}
          useCoverBackground={board.useCoverBackground}
          open
          onOpenChange={setPreferencesOpen}
        />
      )}
      {archivedListsOpen && (
        <ArchivedListsDialog
          lists={archivedLists}
          open
          onOpenChange={setArchivedListsOpen}
        />
      )}
      {archivedCardsOpen && (
        <ArchivedCardsDialog
          cards={archivedCards}
          open
          onOpenChange={setArchivedCardsOpen}
        />
      )}
      {exportOpen && (
        <BoardExportDialog
          boardId={board.id}
          boardName={board.name}
          open
          onOpenChange={setExportOpen}
        />
      )}
      {importOpen && (
        <TrelloImportDialog
          workspaceId={board.workspace.id}
          workspaceName={board.workspace.name}
          open
          onOpenChange={setImportOpen}
        />
      )}

      {switchOpen && (
        <Dialog open onOpenChange={setSwitchOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Switch board</DialogTitle>
              <DialogDescription>
                Jump to another board in {board.workspace.name}.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-80 space-y-1 overflow-y-auto">
              {workspaceBoards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSwitchOpen(false);
                    if (item.id !== board.id) router.push(`/b/${item.id}`);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                    item.id === board.id
                      ? "border-border bg-muted text-foreground"
                      : "border-transparent hover:bg-muted",
                  )}
                >
                  <span className="truncate font-medium">{item.name}</span>
                  {item.id === board.id && (
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Current
                    </span>
                  )}
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
      {archiveOpen && (
        <ArchiveBoardDialog
          boardId={board.id}
          boardName={board.name}
          workspaceId={board.workspace.id}
          open
          onOpenChange={setArchiveOpen}
        />
      )}
      {deleteOpen && (
        <DeleteBoardDialog
          boardId={board.id}
          boardName={board.name}
          workspaceId={board.workspace.id}
          open
          onOpenChange={setDeleteOpen}
        />
      )}

      {searchOpen && (
        <CommandDialog
          open
          onOpenChange={setSearchOpen}
          title="Search this board"
          description="Find a card and open it"
          className="sm:max-w-xl"
        >
          <Command>
            <CommandInput placeholder="Search cards on this board…" />
            <CommandList>
              <CommandEmpty>No matching cards.</CommandEmpty>
              <CommandGroup heading="Cards">
                {cards.map((card) => (
                  <CommandItem
                    key={card.id}
                    value={`${card.title} ${card.id}`}
                    onSelect={() => {
                      setSearchOpen(false);
                      onOpenCard(card.id);
                    }}
                  >
                    <Layers className="size-4 text-muted-foreground" />
                    <span className="truncate">{card.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </CommandDialog>
      )}
    </header>
  );
});

function FilterSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="size-3" />
        {title}
      </p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
