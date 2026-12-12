"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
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
import {
  createCustomField,
  deleteCustomField,
} from "@/features/custom-fields/actions";

type Field = {
  id: string;
  name: string;
  type: "TEXT" | "NUMBER" | "SELECT";
  options: string[];
};

export function ManageCustomFieldsDialog({
  boardId,
  fields,
  open,
  onOpenChange,
}: {
  boardId: string;
  fields: Field[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<"TEXT" | "NUMBER" | "SELECT">("TEXT");
  const [options, setOptions] = useState("");
  const [pending, startTransition] = useTransition();

  function addField() {
    if (!name.trim()) {
      toast.error("Give the field a name.");
      return;
    }
    startTransition(async () => {
      const result = await createCustomField({
        boardId,
        name,
        type,
        options:
          type === "SELECT"
            ? options
                .split(",")
                .map((option) => option.trim())
                .filter(Boolean)
            : [],
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Field added.");
      setName("");
      setType("TEXT");
      setOptions("");
      router.refresh();
    });
  }

  function removeField(field: Field) {
    startTransition(async () => {
      const result = await deleteCustomField(field.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Field removed.");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-muted-foreground" />
            Custom fields
          </DialogTitle>
          <DialogDescription>
            Add board-specific fields like estimate, environment, or client.
            Values stay on each card.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="custom-field-name">Field name</Label>
            <Input
              id="custom-field-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Estimate"
              maxLength={60}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="custom-field-type">Type</Label>
              <Select
                value={type}
                onValueChange={(value) =>
                  setType(value as "TEXT" | "NUMBER" | "SELECT")
                }
              >
                <SelectTrigger id="custom-field-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TEXT">Text</SelectItem>
                  <SelectItem value="NUMBER">Number</SelectItem>
                  <SelectItem value="SELECT">Select</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {type === "SELECT" && (
              <div className="space-y-2">
                <Label htmlFor="custom-field-options">Options</Label>
                <Input
                  id="custom-field-options"
                  value={options}
                  onChange={(event) => setOptions(event.target.value)}
                  placeholder="Small, Medium, Large"
                />
              </div>
            )}
          </div>

          <Button onClick={addField} disabled={pending} className="w-full gap-1.5">
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Add field
          </Button>

          {fields.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
              No custom fields yet.
            </p>
          ) : (
            <div className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/70">
              {fields.map((field) => (
                <div key={field.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{field.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {field.type === "TEXT"
                        ? "Text"
                        : field.type === "NUMBER"
                          ? "Number"
                          : `Select · ${field.options.join(", ")}`}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Delete ${field.name}`}
                    onClick={() => removeField(field)}
                    disabled={pending}
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
