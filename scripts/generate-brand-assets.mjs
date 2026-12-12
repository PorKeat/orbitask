import { promises as fs } from "node:fs";
import sharp from "sharp";

async function main() {
  await fs.mkdir("public/brand", { recursive: true });
  await fs.mkdir("src/app", { recursive: true });

  await sharp("public/brand/orbitask-mark.svg")
    .resize({ width: 1200 })
    .png()
    .toFile("public/brand/orbitask-mark.png");

  await sharp("public/brand/orbitask-mark-square.svg")
    .resize(1024, 1024)
    .png()
    .toFile("public/brand/orbitask-mark-square.png");

  const tile = await sharp("public/brand/orbitask-app-icon-base.svg")
    .resize(512, 512)
    .png()
    .toBuffer();
  const mark = await sharp("public/brand/orbitask-mark-square.png")
    .resize(360, 360)
    .png()
    .toBuffer();

  await sharp(tile)
    .composite([{ input: mark, left: 76, top: 76 }])
    .png()
    .toFile("public/brand/orbitask-app-icon-512.png");

  await sharp("public/brand/orbitask-app-icon-512.png")
    .flatten({ background: "#0A0B0E" })
    .resize(180, 180)
    .png()
    .toFile("src/app/apple-icon.png");

  const ogBase = await sharp("public/brand/orbitask-og-base.svg")
    .resize(1200, 630)
    .png()
    .toBuffer();
  const ogMark = await sharp("public/brand/orbitask-mark.png")
    .resize({ width: 380 })
    .png()
    .toBuffer();

  await sharp(ogBase)
    .composite([{ input: ogMark, left: 80, top: 132 }])
    .png()
    .toFile("public/brand/orbitask-og.png");

  console.log("Generated Orbitask brand assets.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
