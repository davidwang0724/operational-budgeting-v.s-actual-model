import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

export async function log(action: string, detail: string) {
  await prisma.auditLog.create({ data: { action, detail } });
}
