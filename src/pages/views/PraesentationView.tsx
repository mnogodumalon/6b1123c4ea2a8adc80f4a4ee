/**
 * src/pages/views/PraesentationView.tsx — „Raumtafel“: je Raum Foto, Größe, Bestuhlung, Ausstattung,
 * passende Veranstaltungsarten, Lageplan, letzte Reinigung, Hausmeister-Kontakt und die kommenden
 * aktiven Buchungen ohne Namen. Nur zum Ansehen, lädt alle 60 Sekunden neu.
 * Route #/ansicht/praesentation (App.tsx), außerhalb des Dashboard-Rahmens.
 */
import { format, parseISO } from 'date-fns';
import { useLiveRecords } from '@/hooks/useLiveRecords';
import { tx, dateFnsLocale } from '@/i18n';
import { countOf } from '@/config/plan';
import { extractRecordId } from '@/services/livingAppsService';
import { formatCurrency, formatDateTime, lookupKey } from '@/lib/formatters';
import { useClock } from '@/lib/polish';
import { RaumBuchenQr } from '@/components/widgets/JoinQr';

const TEXT = { fontSize: 'clamp(1.5rem, 2.8vh, 3rem)' } as const;
const SMALL = { fontSize: 'clamp(1.25rem, 2.2vh, 2.25rem)' } as const;
const HEAD = { fontSize: 'clamp(2rem, 4.5vh, 4.5rem)' } as const;

export default function PraesentationView() {
  const raeume = useLiveRecords('raeume', { intervalMs: 60000 });
  const buchungen = useLiveRecords('buchungen', { intervalMs: 60000 });
  const clock = useClock();
  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const loc = { locale: dateFnsLocale() };

  const coming = buchungen.records
    .filter(b => lookupKey(b.fields.status) !== 'abgesagt' && (b.fields.ende ?? b.fields.beginn ?? '').slice(0, 16) >= nowKey)
    .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''));
  const live = !raeume.stale && !buchungen.stale;
  const failed = (raeume.error && raeume.records.length === 0) || (buchungen.error && buchungen.records.length === 0);

  return (
    <main className="min-h-dvh bg-background p-8 text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-semibold" style={HEAD}>{tx('Raumtafel')}</h1>
        <div className="flex flex-wrap items-center gap-4" style={SMALL}>
          <span className="inline-flex items-center gap-2">
            <span className={`inline-block h-3 w-3 rounded-full ${live ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {live ? tx('Live') : tx('Verbindung unterbrochen')}
          </span>
          <span className="text-muted-foreground">{countOf('raeume', raeume.records.length, tx('Räume'))}</span>
          <span className="text-muted-foreground">{format(clock, 'EEEE, dd.MM. HH:mm', loc)}</span>
        </div>
      </div>

      {failed && (
        <p role="alert" data-live-error className="mt-6 text-destructive" style={TEXT}>
          {raeume.unauthorized || buchungen.unauthorized
            ? tx('Bitte melde dich an, um diese Ansicht zu sehen.')
            : tx('Die Daten konnten nicht geladen werden.')}
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        {raeume.records.map(r => {
          const f = r.fields;
          const own = coming.filter(b => extractRecordId(b.fields.raum) === r.record_id).slice(0, 5);
          return (
            <section key={r.record_id} className="flex flex-col overflow-hidden rounded-3xl border border-border bg-card">
              {f.foto ? (
                <img src={f.foto} alt={f.bezeichnung?.label ?? ''} className="h-48 w-full object-cover" />
              ) : null}
              <div className="flex flex-col gap-3 p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold" style={{ fontSize: 'clamp(1.75rem, 3.6vh, 3.5rem)' }}>{f.bezeichnung?.label}</h2>
                  {f.stundensatz != null && <span style={SMALL}>{tx`${formatCurrency(f.stundensatz)} pro Stunde`}</span>}
                </div>
                <p style={SMALL} className="text-muted-foreground">
                  {[f.groesse_qm != null ? `${f.groesse_qm} m²` : '', f.bestuhlung?.label ?? ''].filter(Boolean).join(' · ')}
                </p>
                {(f.ausstattung?.length ?? 0) > 0 && (
                  <p style={SMALL}>{f.ausstattung!.map(a => a.label).join(' · ')}</p>
                )}
                {(f.veranstaltungsarten?.length ?? 0) > 0 && (
                  <p style={SMALL} className="text-muted-foreground">
                    {tx('Passend für')}: {f.veranstaltungsarten!.map(v => v.label).join(', ')}
                  </p>
                )}
                <p style={SMALL} className="text-muted-foreground">{tx('Zuletzt gereinigt')}: {formatDateTime(f.letzte_reinigung)}</p>
                <p style={SMALL}>
                  {[f.hausmeister_vorname, f.hausmeister_nachname].filter(Boolean).join(' ')}
                  {f.hausmeister_telefon ? ` · ${f.hausmeister_telefon}` : ''}
                  {f.hausmeister_email ? ` · ${f.hausmeister_email}` : ''}
                </p>
                {f.lageplan && (
                  <img src={f.lageplan} alt={tx('Lageplan')} className="max-h-48 w-full rounded-xl border border-border object-contain" />
                )}
                <div className="border-t border-border pt-3">
                  <h3 className="font-semibold" style={SMALL}>{tx('Belegt')}</h3>
                  {own.length === 0 ? (
                    <p style={SMALL} className="text-muted-foreground">{tx('Aktuell keine Buchung — frei.')}</p>
                  ) : (
                    <ul style={SMALL}>
                      {own.map(b => (
                        <li key={b.record_id}>
                          {b.fields.beginn ? format(parseISO(b.fields.beginn), 'EEE dd.MM. HH:mm', loc) : '—'}
                          {b.fields.ende ? `–${format(parseISO(b.fields.ende), 'HH:mm', loc)}` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-6">
        <RaumBuchenQr size="22vh" showLink />
        <p style={SMALL} className="text-muted-foreground">{tx('Raum online buchen')}</p>
      </div>
    </main>
  );
}
