import { prisma } from "./prisma";

/**
 * Giorni dei piani Hyrox dell'utente (preparazioni Hyrox o piani suoi con
 * Hyrox nel nome): una seduta fatta da uno di questi giorni è Hyrox.
 */
export async function hyroxDayIds(userId: string): Promise<Set<string>> {
  const days = await prisma.programDay.findMany({
    where: {
      program: {
        OR: [
          { preps: { some: { userId, kind: "hyrox" } } },
          { creatorId: userId, name: { contains: "hyrox", mode: "insensitive" } },
        ],
      },
    },
    select: { id: true },
  });
  return new Set(days.map((d) => d.id));
}
