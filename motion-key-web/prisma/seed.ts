import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

type Fixture = { email: string; password: string };

const FIXTURES: Fixture[] = [
  { email: "user@example.com", password: "password" },
];

async function main() {
  for (const f of FIXTURES) {
    const passwordHash = await bcrypt.hash(f.password, 12);
    const user = await prisma.user.upsert({
      where: { email: f.email },
      update: { passwordHash },
      create: { email: f.email, passwordHash },
    });
    console.log(`seeded user: ${user.email} (id=${user.id})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
