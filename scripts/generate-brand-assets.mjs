import { promises as fs } from "node:fs";
import sharp from "sharp";

async function main() {
  await fs.mkdir("public/brand", { recursive: true });
  await fs.mkdir("src/app", { recursive: true });

  // Transparent wide master from the supplied logo
  await sharp("public/brand/taskflow-mark.svg")
    .resize({ width: 1200 })
    .png()
    .toFile("public/brand/taskflow-mark.png");

  // Square, padded transparent mark for icons
  await sharp("public/brand/taskflow-mark-square.svg")
    .resize(1024, 1024)
    .png()
    .toFile("public/brand/taskflow-mark-square.png");

  // App icon: dark rounded tile with the square mark composited on top
  const tile = await sharp("public/brand/taskflow-app-icon-base.svg")
    .resize(512, 512)
    .png()
    .toBuffer();
  const mark = await sharp("public/brand/taskflow-mark-square.png")
    .resize(360, 360)
    .png()
    .toBuffer();

  await sharp(tile)
    .composite([{ input: mark, left: 76, top: 76 }])
    .png()
    .toFile("public/brand/taskflow-app-icon-512.png");

  await sharp("public/brand/taskflow-app-icon-512.png")
    .flatten({ background: "#050814" })
    .resize(180, 180)
    .png()
    .toFile("src/app/apple-icon.png");

  // OG image: base layout plus the wide logo
  const ogBase = await sharp("public/brand/taskflow-og-base.svg")
    .resize(1200, 630)
    .png()
    .toBuffer();
  const ogMark = await sharp("public/brand/taskflow-mark.png")
    .resize({ width: 240 })
    .png()
    .toBuffer();

  await sharp(ogBase)
    .composite([{ input: ogMark, left: 80, top: 208 }])
    .png()
    .toFile("public/brand/taskflow-og.png");

  console.log("Generated TaskFlow brand assets from the supplied logo.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
