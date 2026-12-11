import "dotenv/config";

import { promises as fs } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.workspace.deleteMany();
  await prisma.user.deleteMany();
  await prisma.verificationToken.deleteMany();
  await fs.rm("uploads/boards", { recursive: true, force: true });
  console.log("Reset completed. Users and workspaces will be re-created on next sign-in.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
