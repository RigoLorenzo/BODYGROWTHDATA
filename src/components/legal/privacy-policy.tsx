import { PRIVACY_UPDATED_LABEL, type Controller } from "@/lib/legal";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl font-bold uppercase tracking-wide">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** Informativa privacy (art. 13 GDPR) in linguaggio semplice */
export function PrivacyPolicy({ controller }: { controller: Controller }) {
  const contact = controller.email ? (
    <a href={`mailto:${controller.email}`} className="font-medium text-foreground underline">
      {controller.email}
    </a>
  ) : (
    "i contatti indicati nell'app"
  );

  return (
    <article className="space-y-7">
      <header>
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none">Privacy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ultimo aggiornamento: {PRIVACY_UPDATED_LABEL}</p>
        <p className="mt-3 text-sm leading-relaxed">
          BodyGrowth è un&apos;app per allenamento, corsa e benessere. Qui trovi, in parole semplici, quali dati usiamo,
          perché, con chi li condividiamo e come puoi controllarli.
        </p>
      </header>

      <Section title="Chi è il titolare">
        <p>
          Titolare del trattamento: <strong>{controller.name ?? "il gestore di BodyGrowth"}</strong>. Per qualsiasi
          richiesta sulla privacy scrivi a {contact}.
        </p>
      </Section>

      <Section title="Quali dati trattiamo">
        <List
          items={[
            <>
              <strong>Account</strong>: nome, email, password (salvata solo in forma cifrata) oppure l&apos;accesso con
              Google o GitHub.
            </>,
            <>
              <strong>Allenamento</strong>: sedute, esercizi, serie, carichi, piani, record, obiettivi, misure corporee
              (es. peso) e corse.
            </>,
            <>
              <strong>Dati sulla salute</strong> (categoria particolare, art. 9 GDPR): se colleghi uno smartwatch o
              un&apos;app (Garmin, Mi Fitness, Strava) importiamo attività, frequenza cardiaca, sonno, passi,
              saturazione e stress.
            </>,
            <>
              <strong>Coach</strong>: i messaggi che scrivi al Coach, le sue risposte e le preferenze che ricorda (es.
              obiettivi, infortuni, attrezzatura).
            </>,
            <>
              <strong>File caricati</strong>: i piani di allenamento che carichi (PDF, Excel, foto) per farli leggere
              all&apos;app.
            </>,
            <>
              <strong>Notifiche</strong>: l&apos;indirizzo tecnico del tuo dispositivo per inviarti le notifiche, se le
              attivi.
            </>,
            <>
              <strong>Dati tecnici</strong>: log del server (es. indirizzo IP, orari, errori) per sicurezza e
              funzionamento.
            </>,
          ]}
        />
      </Section>

      <Section title="Perché e su quale base">
        <List
          items={[
            <>
              Fornirti l&apos;app e le sue funzioni: <strong>esecuzione del servizio</strong> che richiedi (art. 6.1.b).
            </>,
            <>
              Dati sulla salute: solo con il tuo <strong>consenso esplicito</strong> (art. 9.2.a), che dai al primo
              accesso. Puoi revocarlo eliminando i dati o l&apos;account.
            </>,
            <>
              Coach: solo con un <strong>consenso separato</strong>, che dai prima di usarlo e puoi revocare dalle
              impostazioni.
            </>,
            <>
              Notifiche: solo se le autorizzi sul dispositivo; le disattivi quando vuoi.
            </>,
            <>
              Sicurezza e prevenzione degli abusi: <strong>legittimo interesse</strong> (art. 6.1.f).
            </>,
          ]}
        />
        <p>Non vendiamo i tuoi dati e non li usiamo per pubblicità.</p>
      </Section>

      <Section title="Il Coach e Anthropic">
        <p>
          Il Coach usa i modelli <strong>Claude di Anthropic</strong>. Quando scrivi al Coach, o se ricevi il suo
          check-in settimanale, inviamo ad Anthropic il tuo messaggio e i dati che servono a rispondere: profilo e
          preferenze, piano, allenamenti, corse e, se li hai collegati, sonno e battito. Quando carichi un piano, il
          file viene letto allo stesso modo. Tutto questo avviene solo con il tuo consenso, che puoi revocare.
        </p>
        <p>
          Secondo le sue condizioni commerciali Anthropic tratta questi dati per nostro conto, <strong>non li usa per
          addestrare i suoi modelli</strong> e li conserva solo per un periodo limitato, per sicurezza.
        </p>
        <p>
          <strong>Voce.</strong> Se parli con il Coach, la registrazione viene trascritta e la risposta letta ad alta
          voce. Quando sono attivi i nostri fornitori, l&apos;audio va a <strong>OpenAI</strong> (trascrizione) e il
          testo della risposta a <strong>ElevenLabs</strong> (voce); altrimenti lo fa il tuo telefono con i servizi
          del suo sistema (Apple o Google). Non salviamo l&apos;audio: resta solo il testo, nella conversazione.
        </p>
        <p>
          Il Coach dà indicazioni generali di allenamento: <strong>non è un medico</strong> e non sostituisce il parere
          di un professionista sanitario.
        </p>
      </Section>

      <Section title="Con chi condividiamo i dati">
        <p>Solo con fornitori che ci servono per far funzionare l&apos;app, come responsabili del trattamento:</p>
        <List
          items={[
            <><strong>Vercel</strong>: hosting dell&apos;app.</>,
            <><strong>Neon</strong>: database.</>,
            <><strong>Anthropic</strong>: il Coach e la lettura dei piani caricati.</>,
            <><strong>OpenAI ed ElevenLabs</strong>: trascrizione e voce del Coach, solo se usi la voce.</>,
            <><strong>Google, Apple, Mozilla</strong>: consegna delle notifiche push al tuo dispositivo.</>,
          ]}
        />
        <p>
          Se colleghi <strong>Garmin, Mi Fitness o Strava</strong>, o accedi con <strong>Google o GitHub</strong>, quei
          servizi trattano i dati secondo le loro informative: noi riceviamo solo ciò che autorizzi.
        </p>
        <p>
          Alcuni fornitori si trovano negli Stati Uniti: il trasferimento avviene con le garanzie previste dal GDPR
          (clausole contrattuali standard o Data Privacy Framework UE-USA).
        </p>
      </Section>

      <Section title="Per quanto tempo">
        <p>
          Conserviamo i dati finché il tuo account è attivo. Se elimini i dati o l&apos;account li cancelliamo subito dal
          database; eventuali copie di backup dei fornitori vengono sovrascritte entro pochi giorni.
        </p>
      </Section>

      <Section title="I tuoi diritti">
        <List
          items={[
            <>Vedere e scaricare i tuoi dati: Impostazioni › Privacy e dati › Esporta.</>,
            <>Correggerli: dal profilo e dalle impostazioni.</>,
            <>Cancellarli: Impostazioni › Privacy e dati › Elimina account.</>,
            <>Revocare il consenso al Coach in qualsiasi momento: Impostazioni › Privacy e dati.</>,
            <>Opporti o limitare il trattamento, e la portabilità dei dati: scrivendo a {contact}.</>,
            <>
              Reclamo al Garante per la protezione dei dati personali (
              <a href="https://www.garanteprivacy.it" className="underline" target="_blank" rel="noreferrer">
                garanteprivacy.it
              </a>
              ).
            </>,
          ]}
        />
      </Section>

      <Section title="Sicurezza">
        <p>
          Connessioni cifrate (HTTPS), password cifrate, chiavi dei servizi solo sul server e accesso ai dati limitato
          al tuo account.
        </p>
      </Section>

      <Section title="Età minima">
        <p>L&apos;app è per chi ha almeno 14 anni. Sotto i 18 anni usala con un adulto di riferimento.</p>
      </Section>

      <Section title="Modifiche">
        <p>
          Se cambiamo questa informativa in modo importante te lo chiediamo di nuovo al prossimo accesso. La data in alto
          indica l&apos;ultima versione.
        </p>
      </Section>
    </article>
  );
}
