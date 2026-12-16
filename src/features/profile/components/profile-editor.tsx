"use client";

import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  removeProfilePhoto,
  updateDisplayName,
} from "@/features/profile/actions";
import {
  DISPLAY_NAME_MAX_LENGTH,
  normalizeDisplayName,
  PROFILE_PHOTO_MAX_BYTES,
} from "@/lib/profile";
import type { CurrentUser } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProfileEditor({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(user.name ?? "");
  const [savedName, setSavedName] = useState(normalizeDisplayName(user.name ?? ""));
  const [nameError, setNameError] = useState<string | null>(null);
  const [namePending, startNameTransition] = useTransition();
  const [image, setImage] = useState(user.image ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, startRemoveTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(user.name ?? "");
    setSavedName(normalizeDisplayName(user.name ?? ""));
  }, [user.name]);

  useEffect(() => {
    setImage(user.image ?? null);
  }, [user.image]);

  const normalizedName = normalizeDisplayName(displayName);
  const nameDirty = normalizedName !== savedName;
  const shownName = normalizedName || user.name;
  const shownImage = previewUrl ?? image;
  const photoBusy = uploading || removing;

  function handleNameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (namePending) return;
    if (!normalizedName) {
      setNameError("Display name is required.");
      return;
    }
    if (normalizedName.length > DISPLAY_NAME_MAX_LENGTH) {
      setNameError(
        `Display name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }
    if (!nameDirty) return;
    setNameError(null);
    startNameTransition(async () => {
      const result = await updateDisplayName({
        displayName: normalizedName,
      });
      if (!result.ok) {
        setNameError(result.error);
        toast.error(result.error);
        return;
      }
      setDisplayName(result.data.displayName);
      setSavedName(result.data.displayName);
      toast.success("Display name updated.");
      router.refresh();
    });
  }

  async function uploadPhoto(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Use a PNG, JPG, WebP, or GIF image.");
      return;
    }
    if (file.size > PROFILE_PHOTO_MAX_BYTES) {
      toast.error("Profile photos must be 15 MB or smaller.");
      return;
    }
    setUploading(true);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        body: form,
      });
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; image?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "Profile photo upload failed.");
      }
      setImage(payload?.image ?? null);
      setPreviewUrl(null);
      toast.success("Profile photo updated.");
      router.refresh();
    } catch (error) {
      setPreviewUrl(null);
      toast.error(
        error instanceof Error ? error.message : "Profile photo upload failed.",
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setUploading(false);
    }
  }

  function removePhoto() {
    startRemoveTransition(async () => {
      const result = await removeProfilePhoto();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPreviewUrl(null);
      setImage(null);
      toast.success("Profile photo removed.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <UserAvatar
          name={shownName}
          image={shownImage}
          className="size-20 text-lg"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium">Profile photo</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            PNG, JPG, WebP, or GIF up to 15 MB. Square photos work best.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoBusy}
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ImagePlus className="size-3.5" />
              )}
              {shownImage ? "Change photo" : "Upload photo"}
            </Button>
            {shownImage && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5 text-muted-foreground"
                onClick={removePhoto}
                disabled={photoBusy}
              >
                {removing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
                Remove
              </Button>
            )}
            <input
              ref={fileInputRef}
              id="profile-photo-input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              aria-label="Profile photo file"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadPhoto(file);
                event.target.value = "";
              }}
            />
          </div>
        </div>
      </div>

      <form onSubmit={handleNameSubmit} className="space-y-2">
        <Label htmlFor="profile-display-name">Display name</Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            id="profile-display-name"
            value={displayName}
            onChange={(event) => {
              setDisplayName(event.target.value);
              if (nameError) setNameError(null);
            }}
            placeholder="How teammates see you"
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            disabled={namePending}
            aria-invalid={Boolean(nameError)}
            aria-describedby={
              nameError
                ? "profile-display-name-error"
                : "profile-display-name-help"
            }
            className="bg-background/70 sm:max-w-sm"
          />
          <Button
            type="submit"
            size="sm"
            className="gap-1.5"
            disabled={namePending || !nameDirty}
          >
            {namePending && <Loader2 className="size-3.5 animate-spin" />}
            Save name
          </Button>
        </div>
        {nameError ? (
          <p
            id="profile-display-name-error"
            role="alert"
            className="text-xs font-medium text-destructive"
          >
            {nameError}
          </p>
        ) : (
          <p
            id="profile-display-name-help"
            className="text-xs text-muted-foreground"
          >
            Shown on boards, cards, comments, and mentions. Your Keycloak
            sign-in details stay the same.
          </p>
        )}
      </form>

      <div className="border-t border-border/60 pt-4">
        <p className="text-sm font-medium">Email</p>
        <p
          className={cn(
            "mt-1 truncate text-sm",
            user.email ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {user.email ?? "No email on file"}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Managed through Keycloak.
        </p>
      </div>
    </div>
  );
}
