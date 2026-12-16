"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isSport, type Sport } from "@/lib/sports";

const KEY = ["user", "sports"] as const;

/** Sport scelti dall'utente; vuoto se non li ha ancora scelti */
export function useSports() {
  return useQuery<Sport[]>({
    queryKey: KEY,
    queryFn: async () => {
      const res = await fetch("/api/user/sports");
      if (!res.ok) throw new Error("Sport non disponibili");
      const { sports } = (await res.json()) as { sports: unknown[] };
      return sports.filter(isSport);
    },
    staleTime: 5 * 60_000,
  });
}

/** Salva gli sport; lancia un errore se il server non risponde */
export async function saveSports(sports: Sport[]): Promise<Sport[]> {
  const res = await fetch("/api/user/sports", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sports }),
  });
  if (!res.ok) throw new Error("Sport non salvati");
  return ((await res.json()) as { sports: Sport[] }).sports;
}

export function useSaveSports() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveSports,
    onSuccess: (sports) => queryClient.setQueryData(KEY, sports),
  });
}
