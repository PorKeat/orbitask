import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import { normalizeDisplayName } from "../src/lib/profile";
import { signIn, uniqueName } from "./helpers";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("profile edits display name and photo across the app", async ({ page }) => {
  await signIn(page);
  const alice = await prisma.user.findUniqueOrThrow({
    where: { email: "alice@example.com" },
    select: { id: true, name: true, image: true },
  });
  const nextName = uniqueName("Sokha Chan");
  let uploadedImage: string | null = null;

  try {
    await page.getByRole("button", { name: "Open account menu" }).click();
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(
      page.getByRole("heading", { name: "Profile", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("alice@example.com")).toBeVisible();

    const nameInput = page.locator("#profile-display-name");
    await expect(nameInput).toHaveValue(alice.name ?? "");
    await nameInput.fill(`  ${nextName.replace(" ", "   ")}  `);
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByText("Display name updated.")).toBeVisible();
    await expect(nameInput).toHaveValue(nextName);

    await page.reload();
    await expect(page.locator("#profile-display-name")).toHaveValue(nextName);
    await expect
      .poll(
        async () =>
          (
            await prisma.user.findUniqueOrThrow({
              where: { id: alice.id },
              select: { name: true },
            })
          ).name,
      )
      .toBe(nextName);

    // The updated name appears in the account menu and home greeting.
    await page.getByRole("button", { name: "Open account menu" }).click();
    await expect(page.getByRole("menuitem", { name: "Profile" })).toBeVisible();
    await expect(
      page.getByRole("menu").getByText(nextName, { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.goto("/");
    await expect(
      page.getByText(`Here's what needs you, ${nextName.split(" ")[0]}.`),
    ).toBeVisible();

    // Profile photo upload, serving, and removal.
    await page.goto("/profile");
    await page.locator("#profile-photo-input").setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await expect(page.getByText("Profile photo updated.")).toBeVisible({
      timeout: 15_000,
    });
    const withPhoto = await prisma.user.findUniqueOrThrow({
      where: { id: alice.id },
      select: { image: true },
    });
    uploadedImage = withPhoto.image;
    expect(uploadedImage).toMatch(/^\/api\/profile\/avatar\//);
    const photoResponse = await page.request.get(uploadedImage!);
    expect(photoResponse.ok()).toBe(true);
    expect(photoResponse.headers()["content-type"]).toContain("image/webp");
    await expect(
      page.getByRole("button", { name: "Change photo" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("Profile photo removed.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Upload photo" }),
    ).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await prisma.user.findUniqueOrThrow({
              where: { id: alice.id },
              select: { image: true },
            })
          ).image,
      )
      .toBeNull();
    const oldResponse = await page.request.get(uploadedImage!);
    expect(oldResponse.status()).toBe(404);
  } finally {
    await prisma.user.update({
      where: { id: alice.id },
      data: { name: alice.name, image: alice.image },
    });
  }
});

test("profile display name validation stays inline", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings/profile");
  const nameInput = page.locator("#profile-display-name");
  await nameInput.fill("   ");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Display name is required.")).toBeVisible();
  await expect(page.locator("#profile-display-name")).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  const alice = await prisma.user.findUniqueOrThrow({
    where: { email: "alice@example.com" },
    select: { id: true, name: true },
  });
  const restored = normalizeDisplayName(alice.name ?? "");
  await nameInput.fill(restored);
  await expect(nameInput).toHaveValue(restored);
});
