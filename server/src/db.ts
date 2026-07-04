import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

export async function log(actor: string | null | undefined, action: string, detail: string) {
  await prisma.auditLog.create({ data: { actor: actor ?? null, action, detail } });
}
