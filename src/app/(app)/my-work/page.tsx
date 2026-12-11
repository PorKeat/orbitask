import Link from "next/link";
import { addDays, endOfDay, startOfDay } from "date-fns";

import { EmptyState } from "@/components/empty-state";
import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { FocusCardRow } from "@/features/boards/components/focus-card-row";
import { requireUser } from "@/lib/auth";
import { getMyWorkCards } from "@/lib/queries";

export default async function MyWorkPage() {
  const user = await requireUser();
  const cards = await getMyWorkCards(user.id);

  const now = new Date();
  const startToday = startOfDay(now);
  const endToday = endOfDay(now);
  const endWeek = endOfDay(addDays(now, 7));

  const groups = [
    {
      label: "Overdue",
      cards: cards.filter(
        (card) => card.dueAt && new Date(card.dueAt) < startToday,
      ),
    },
    {
      label: "Today",
      cards: cards.filter((card) => {
        if (!card.dueAt) return false;
        const due = new Date(card.dueAt);
        return due >= startToday && due <= endToday;
      }),
    },
    {
      label: "Next 7 days",
      cards: cards.filter((card) => {
        if (!card.dueAt) return false;
        const due = new Date(card.dueAt);
        return due > endToday && due <= endWeek;
      }),
    },
    {
      label: "Later",
      cards: cards.filter(
        (card) => card.dueAt && new Date(card.dueAt) > endWeek,
      ),
    },
    {
      label: "No date",
      cards: cards.filter((card) => !card.dueAt),
    },
  ].filter((group) => group.cards.length > 0);

  return (
    <PageContainer>
      <div className="max-w-4xl">
        <PageHeader
          title="My work"
          description={
            cards.length > 0
              ? `${cards.length} open ${cards.length === 1 ? "card" : "cards"} assigned to you, grouped by due date.`
              : "Cards assigned to you across every board."
          }
        />

        {cards.length === 0 ? (
          <EmptyState
            title="Nothing assigned to you yet"
            description="Open a board and assign cards to yourself to build your focus list."
            action={
              <Button asChild variant="outline">
                <Link href="/boards">Go to boards</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.label}>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-xs font-medium text-foreground/80">
                    {group.label}
                  </h2>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {group.cards.length}
                  </span>
                </div>
                <div className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border bg-card">
                  {group.cards.map((card) => (
                    <FocusCardRow key={card.id} card={card} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
