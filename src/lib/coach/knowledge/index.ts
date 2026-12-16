import { CORSA } from "./corsa";
import { DOLORE } from "./dolore";
import { ENDURANCE } from "./endurance";
import { FORZA } from "./forza";
import { HYROX } from "./hyrox";
import { IBRIDO } from "./ibrido";
import { IPERTROFIA } from "./ipertrofia";
import { NUTRIZIONE } from "./nutrizione";
import { PROFILI } from "./profili";
import { RECUPERO } from "./recupero";
import { TECNICA } from "./tecnica";

/**
 * Guide del Coach: le conoscenze da professionista (preparatore, coach di
 * corsa, di forza, di gare ibride, nutrizione e recupero) caricate solo quando
 * servono, con get_coaching_guide. Il prompt resta corto e in cache, e il
 * modello legge la guida giusta prima di programmare o rispondere.
 */
export const GUIDES = {
  ipertrofia: { title: "Ipertrofia e bodybuilding", text: IPERTROFIA },
  forza: { title: "Forza e powerlifting", text: FORZA },
  corsa: { title: "Corsa: zone, passi, allenamenti e gare", text: CORSA },
  ibrido: { title: "Allenamento ibrido forza + corsa", text: IBRIDO },
  hyrox: { title: "Hyrox e gare ibride funzionali", text: HYROX },
  endurance: { title: "Bici, nuoto, camminata e altro cardio", text: ENDURANCE },
  recupero: { title: "Recupero, sonno e prontezza", text: RECUPERO },
  nutrizione: { title: "Nutrizione e integratori", text: NUTRIZIONE },
  dolore: { title: "Dolore, fastidi e prevenzione infortuni", text: DOLORE },
  tecnica: { title: "Esercizi, tecnica e sostituzioni", text: TECNICA },
  profili: { title: "Principianti, over 40, donne, poco tempo", text: PROFILI },
} as const;

export type GuideTopic = keyof typeof GUIDES;

export const GUIDE_TOPICS = Object.keys(GUIDES) as [GuideTopic, ...GuideTopic[]];

export function coachingGuide(topic: GuideTopic): { topic: GuideTopic; title: string; guide: string } {
  const { title, text } = GUIDES[topic];
  return { topic, title, guide: text };
}
