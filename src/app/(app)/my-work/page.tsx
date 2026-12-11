import Link from "next/link";
import { addDays, endOfDay, startOfDay } from "date-fns";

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
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="max-w-4xl">
        <header className="mb-7">
          <h1 className="text-[26px] font-semibold tracking-tight sm:text-[28px]">
            My work
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {cards.length > 0
              ? `${cards.length} open ${cards.length === 1 ? "card" : "cards"} assigned to you, grouped by due date.`
              : "Cards assigned to you across every board."}
          </p>
        </header>

        {cards.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
            <p className="text-sm font-medium">Nothing assigned to you yet.</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Open a board and assign cards to yourself to build your focus
              list.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/boards">Go to boards</Link>
            </Button>
          </div>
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
    </div>
  );
}
