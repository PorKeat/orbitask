"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Lock,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import { StepTypeIcon } from "@/components/step-type-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { transitionCardWorkflow } from "@/features/cards/actions";
import type { BoardCard } from "@/features/boards/types";
import { resolveStepTypeDefinition } from "@/lib/step-types";
import {
  cardWorkflowNode,
  incomingTransitions,
  outgoingTransitions,
  type BoardWorkflow,
} from "@/lib/workflow";

export function CardWorkflowActions({
  card,
  workflow,
  onTransitioned,
}: {
  card: BoardCard;
  workflow: BoardWorkflow;
  onTransitioned?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const current = cardWorkflowNode(workflow, card);
  const transitions = current ? outgoingTransitions(workflow, current.id) : [];
  const incoming = current ? incomingTransitions(workflow, current.id) : [];

  function move(targetNodeId: string) {
    startTransition(async () => {
      const result = await transitionCardWorkflow({
        cardId: card.id,
        targetNodeId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
      onTransitioned?.();
    });
  }

  if (!current) return null;
  const currentType = resolveStepTypeDefinition(current);
  const completesCard = currentType.behaviors.completesCard;
  const lockedOut = currentType.behaviors.lockCards;
  const markDone = completesCard && !card.completed;
  const reopen = completesCard && card.completed && incoming.length > 0;
  const directTransition = transitions.length === 1 ? transitions[0] : null;

  return (
    <div className="flex items-center gap-1.5">
      {markDone ? (
        <Button
          size="sm"
          className="gap-1.5"
          onClick={() => move(current.id)}
          disabled={pending}
        >
          <CheckCircle2 className="size-4" />
          <span className="hidden sm:inline">Mark done</span>
        </Button>
      ) : lockedOut && (reopen || transitions.length > 0) ? (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled
          title="Cards in this step are locked from moving out. Update the step type behavior first."
        >
          <Lock className="size-4" />
          <span className="hidden sm:inline">Step locked</span>
        </Button>
      ) : reopen ? (
        incoming.length === 1 ? (
          <Button
            variant="secondary"
            size="sm"
            className="gap-1.5"
            onClick={() => move(incoming[0].source.id)}
            disabled={pending}
          >
            <RotateCcw className="size-4" />
            <span className="hidden max-w-48 truncate sm:inline">
              Reopen to {incoming[0].source.label}
            </span>
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="sm"
                className="gap-1.5"
                disabled={pending}
              >
                <RotateCcw className="size-4" />
                <span className="hidden sm:inline">Reopen</span>
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Reopen to</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {incoming.map(({ source }) => (
                <DropdownMenuItem
                  key={source.id}
                  onSelect={() => move(source.id)}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: source.color }}
                  />
                  {source.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      ) : directTransition ? (
        <Button
          size="sm"
          className="gap-1.5"
          onClick={() => move(directTransition.target.id)}
          disabled={pending}
        >
          <ArrowRight className="size-4" />
          <span className="hidden max-w-48 truncate sm:inline">
            {directTransition.edge.label ??
              `Move to ${directTransition.target.label}`}
          </span>
        </Button>
      ) : transitions.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="gap-1.5" disabled={pending}>
              <ArrowRight className="size-4" />
              <span className="hidden sm:inline">Next step</span>
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>Move this card to</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {transitions.map(({ edge, target }) => {
              const targetType = resolveStepTypeDefinition(target);
              return (
                <DropdownMenuItem
                  key={edge.id}
                  onSelect={() => move(target.id)}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: target.color }}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {edge.label ?? target.label}
                  </span>
                  {targetType.id !== "standard" && (
                    <span style={{ color: targetType.color }}>
                      <StepTypeIcon
                        icon={targetType.icon}
                        className="size-3.5"
                      />
                    </span>
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled
          title="Open Board flow to connect a next step."
        >
          <ArrowRight className="size-4" />
          <span className="hidden sm:inline">No next step</span>
        </Button>
      )}
    </div>
  );
}
