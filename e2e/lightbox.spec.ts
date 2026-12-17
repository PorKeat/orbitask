import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import { createWorkspace, signIn, uniqueName } from "./helpers";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("attachment image preview navigates between slides without closing the card", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Preview Space"));

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(uniqueName("Preview Board"));
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    const cardName = uniqueName("Preview Card");
    await page.getByRole("button", { name: "Add a card" }).first().click();
    const composer = page.getByPlaceholder("Enter a title…").first();
    await composer.fill(cardName);
    await composer.press("Enter");
    await page.getByText(cardName, { exact: true }).click();

    const cardDialog = page.getByRole("dialog");
    await cardDialog.locator('input[type="file"]').setInputFiles([
      { name: "one.png", mimeType: "image/png", buffer: PNG },
      { name: "two.png", mimeType: "image/png", buffer: PNG },
    ]);
    await expect(cardDialog.getByText("one.png")).toBeVisible({
      timeout: 20_000,
    });
    await expect(cardDialog.getByText("two.png")).toBeVisible({
      timeout: 20_000,
    });

    // Open the first image in the lightbox and move to the next one.
    await cardDialog.locator('button:has(img[alt="one.png"])').click();
    const lightbox = page.locator(".yarl__portal");
    await expect(lightbox).toBeVisible();
    const currentSlide = page.locator(".yarl__slide_current img").first();
    const firstSrc = await currentSlide.getAttribute("src");

    await page.locator(".yarl__navigation_next").click();
    await expect
      .poll(async () => currentSlide.getAttribute("src"))
      .not.toBe(firstSrc);
    const secondSrc = await currentSlide.getAttribute("src");
    await expect(lightbox).toBeVisible();
    await expect(cardDialog).toBeVisible();

    // Keyboard and previous navigation work, and Escape only closes the preview.
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => currentSlide.getAttribute("src"))
      .toBe(firstSrc);
    await page.locator(".yarl__navigation_prev").click();
    await expect
      .poll(async () => currentSlide.getAttribute("src"))
      .toBe(secondSrc);

    await page.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
    await expect(cardDialog).toBeVisible();
    await expect(cardDialog.getByText("one.png")).toBeVisible();
  } finally {
    await prisma.workspace
      .delete({ where: { id: workspaceId } })
      .catch(() => {});
  }
});
