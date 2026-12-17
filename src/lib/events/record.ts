import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { EventName, EventProps } from "./names";

/**
 * Registra un evento senza mai far fallire la richiesta che lo genera:
 * una misura persa è meglio di una seduta non salvata.
 */
export async function recordEvent(userId: string, name: EventName, props?: EventProps): Promise<void> {
  try {
    await prisma.productEvent.create({
      data: { userId, name, props: (props ?? undefined) as Prisma.InputJsonValue | undefined },
    });
  } catch (error) {
    console.error("product event", name, error);
  }
}
