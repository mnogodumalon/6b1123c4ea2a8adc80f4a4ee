import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  IconPlus, IconCalendarEvent, IconCash, IconBan, IconPhone, IconMail, IconMap,
  IconPresentation, IconWorld, IconClock,
} from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf, viewHref } from '@/config/plan';
import type { EnrichedBuchungen } from '@/types/enriched';
import { extractRecordId } from '@/services/livingAppsService';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { useClock, gruss, namen } from '@/lib/polish';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { Button } from '@/components/ui/button';
import { CalendarWidget, useCalendar, type CalendarEvent } from '@/components/widgets/CalendarWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';

type Filter = 'alle' | 'kommend' | 'offen' | 'abgesagt';

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { raeume, buchungen, raeumeMap } = data;
  const clock = useClock();
  const cal = useCalendar({ initialView: 'week' });
  const [filter, setFilter] = useState<Filter>('alle');

  // Next workflow step of a booking — both writes belong to flows (they record who and when).
  const stepFor = (b: EnrichedBuchungen) => {
    if (lookupKeyOf(b.fields.status) === 'abgesagt') return undefined;
    if (lookupKeyOf(b.fields.zahlung_status) === 'offen') {
      const go = flowActionFor('buchungen', 'zahlung_status', b.record_id, 'bezahlt');
      if (go) return { label: tx('Zahlung erfassen'), onClick: go };
    }
    const go = flowActionFor('buchungen', 'status', b.record_id, 'abgesagt');
    return go ? { label: tx('Buchung absagen'), onClick: go } : undefined;
  };

  const crud = useEntityCrud(data, {
    footer: top => (top.type === 'buchungen' ? stepFor(top.record) : undefined),
  });
  const enrichedBuchungen = crud.enriched.buchungen;

  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const roomOf = (b: EnrichedBuchungen) => raeumeMap.get(extractRecordId(b.fields.raum) ?? '');
  const roomName = (b: EnrichedBuchungen) => roomOf(b)?.fields.bezeichnung?.label ?? tx('Ohne Raum');
  const personOf = (b: EnrichedBuchungen) =>
    [b.fields.vorname, b.fields.nachname].filter(Boolean).join(' ') || b.fields.verein || tx('Ohne Name');

  const aktiv = useMemo(
    () => enrichedBuchungen.filter(b => lookupKeyOf(b.fields.status) !== 'abgesagt'),
    [enrichedBuchungen],
  );
  const abgesagt = useMemo(
    () => enrichedBuchungen.filter(b => lookupKeyOf(b.fields.status) === 'abgesagt'),
    [enrichedBuchungen],
  );
  const byBeginn = (a: EnrichedBuchungen, b: EnrichedBuchungen) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? '');
  const kommend = useMemo(
    () => aktiv.filter(b => (b.fields.ende ?? b.fields.beginn ?? '').slice(0, 16) >= nowKey).sort(byBeginn),
    [aktiv, nowKey],
  );
  const offen = useMemo(
    () => aktiv.filter(b => lookupKeyOf(b.fields.zahlung_status) === 'offen').sort(byBeginn),
    [aktiv],
  );
  const offeneSumme = offen.reduce((s, b) => s + (b.fields.mietpreis ?? 0), 0);

  const shown = filter === 'abgesagt' ? abgesagt : filter === 'offen' ? offen : filter === 'kommend' ? kommend : aktiv;
  const events: CalendarEvent[] = useMemo(
    () => shown.filter(b => b.fields.beginn).map(b => ({
      id: `buchung:${b.record_id}`,
      start: b.fields.beginn!,
      end: b.fields.ende,
      title: `${roomName(b)} · ${personOf(b)}`,
      subtitle: b.fields.verein,
      tone: lookupKeyOf(b.fields.status) === 'abgesagt' ? 'default'
        : lookupKeyOf(b.fields.zahlung_status) === 'offen' ? 'warning' : 'success',
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shown, raeumeMap],
  );

  const chartRows: ChartRow<EnrichedBuchungen>[] = aktiv.map(b => ({ id: `buchung:${b.record_id}`, data: b }));

  const toggle = (f: Filter) => setFilter(cur => (cur === f ? 'alle' : f));
  const openBooking = (id: string) => {
    const rec = enrichedBuchungen.find(b => b.record_id === id);
    if (rec) crud.buchungen.openDetail(rec);
  };
  const slot = (b: EnrichedBuchungen) => {
    if (!b.fields.beginn) return '—';
    const loc = { locale: dateFnsLocale() };
    const s = parseISO(b.fields.beginn);
    const end = b.fields.ende ? parseISO(b.fields.ende) : null;
    return `${format(s, 'EEE dd.MM. HH:mm', loc)}${end ? `–${format(end, 'HH:mm', loc)}` : ''}`;
  };

  const next = kommend[0];
  const roomNames = raeume.map(r => r.fields.bezeichnung?.label ?? '').filter(Boolean);
  const context = next
    ? tx`Als Nächstes belegt ${personOf(next)} den Raum „${roomName(next)}“ — ${slot(next)}.`
    : roomNames.length > 0
      ? tx`Keine kommenden Buchungen — ${namen(roomNames, 3)} sind frei.`
      : tx`Lege zuerst deine Räume an, dann können Buchungen eingehen.`;

  const raumtafel = (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{tx('Raumtafel')}</h2>
        <a
          href={viewHref('praesentation')}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <IconPresentation size={16} className="shrink-0" />
          {tx('Tafel ohne Menü öffnen')}
        </a>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {raeume.map(r => {
          const f = r.fields;
          const coming = kommend.filter(b => extractRecordId(b.fields.raum) === r.record_id).slice(0, 4);
          return (
            <article key={r.record_id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
              <button type="button" onClick={() => crud.raeume.openDetail(r)} className="block w-full text-left">
                {f.foto ? (
                  <img src={f.foto} alt={f.bezeichnung?.label ?? ''} className="h-36 w-full object-cover" />
                ) : (
                  <div className="flex h-36 w-full items-center justify-center bg-muted text-muted-foreground">
                    <IconMap size={36} />
                  </div>
                )}
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pt-3">
                  <h3 className="min-w-0 truncate font-semibold">{f.bezeichnung?.label ?? tx('Raum')}</h3>
                  <span className="text-sm font-medium">
                    {f.stundensatz != null ? tx`${formatCurrency(f.stundensatz)} pro Stunde` : ''}
                  </span>
                </div>
              </button>
              <div className="flex flex-1 flex-col gap-2 px-4 pb-4 pt-1 text-sm">
                <p className="text-muted-foreground">
                  {[f.groesse_qm != null ? `${f.groesse_qm} m²` : '', f.bestuhlung?.label ?? ''].filter(Boolean).join(' · ')}
                </p>
                {(f.ausstattung?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {f.ausstattung!.map(a => (
                      <span key={a.key} className="rounded-full bg-muted px-2 py-0.5 text-xs">{a.label}</span>
                    ))}
                  </div>
                )}
                {(f.veranstaltungsarten?.length ?? 0) > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {tx('Passend für')}: {f.veranstaltungsarten!.map(v => v.label).join(', ')}
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <IconClock size={14} className="shrink-0" />
                  {tx('Zuletzt gereinigt')}: {formatDateTime(f.letzte_reinigung)}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  {(f.hausmeister_vorname || f.hausmeister_nachname) && (
                    <span className="font-medium">{[f.hausmeister_vorname, f.hausmeister_nachname].filter(Boolean).join(' ')}</span>
                  )}
                  {f.hausmeister_telefon && (
                    <a href={`tel:${f.hausmeister_telefon}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                      <IconPhone size={14} className="shrink-0" />{f.hausmeister_telefon}
                    </a>
                  )}
                  {f.hausmeister_email && (
                    <a href={`mailto:${f.hausmeister_email}`} className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline">
                      <IconMail size={14} className="shrink-0" /><span className="truncate">{f.hausmeister_email}</span>
                    </a>
                  )}
                  {f.hausverwaltung_url && (
                    <a href={f.hausverwaltung_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      <IconWorld size={14} className="shrink-0" />{tx('Hausverwaltung')}
                    </a>
                  )}
                  {f.lageplan && (
                    <a href={f.lageplan} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      <IconMap size={14} className="shrink-0" />{tx('Lageplan')}
                    </a>
                  )}
                </div>
                <div className="mt-1 border-t border-border pt-2">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{tx('Belegt')}</p>
                  {coming.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{tx('Aktuell keine Buchung — frei.')}</p>
                  ) : (
                    <ul className="space-y-0.5 text-xs">
                      {coming.map(b => <li key={b.record_id}>{slot(b)}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="mt-1 text-muted-foreground">{context}</p>
        </div>
        {crud.buchungen.canWrite && (
          <Button onClick={() => crud.buchungen.openCreate({ status: 'aktiv', zahlung_status: 'offen' })}>
            <IconPlus size={16} className="mr-1.5 shrink-0" />{tx('Neue Buchung')}
          </Button>
        )}
      </header>

      <DashboardGrid
        variant="split"
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Kommende Buchungen')}
              value={kommend.length}
              icon={<IconCalendarEvent size={18} className="text-muted-foreground" />}
              onClick={() => toggle('kommend')}
              active={filter === 'kommend'}
            />
            <StatStripItem
              title={tx('Offene Miete')}
              value={offen.length > 0 ? formatCurrency(offeneSumme) : tx('Alles bezahlt')}
              icon={<IconCash size={18} className="text-muted-foreground" />}
              tone={offen.length > 0 ? 'warning' : 'default'}
              onClick={() => toggle('offen')}
              active={filter === 'offen'}
            />
            <StatStripItem
              title={tx('Abgesagt')}
              value={abgesagt.length}
              icon={<IconBan size={18} className="text-muted-foreground" />}
              onClick={() => toggle('abgesagt')}
              active={filter === 'abgesagt'}
            />
          </StatStrip>
        }
        primary={
          <CalendarWidget
            events={events}
            view={cal.view}
            referenceDate={cal.cursor}
            locale={dateFnsLocale()}
            onViewChange={cal.setView}
            onCursorChange={cal.setCursor}
            onEventClick={ev => openBooking(ev.id.split(':')[1] ?? '')}
            onRangeCreate={crud.buchungen.canWrite ? (start, end) => {
              crud.buchungen.openCreate({
                beginn: format(start, "yyyy-MM-dd'T'HH:mm"),
                ende: format(end, "yyyy-MM-dd'T'HH:mm"),
                status: 'aktiv',
                zahlung_status: 'offen',
              });
            } : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Offene Zahlung')}
              items={offen.map(b => {
                const go = flowActionFor('buchungen', 'zahlung_status', b.record_id, 'bezahlt');
                return {
                  id: b.record_id,
                  title: `${personOf(b)} · ${roomName(b)}`,
                  secondLine: (
                    <>
                      <span className="font-medium text-amber-600">{formatCurrency(b.fields.mietpreis)}</span>
                      <span className="text-muted-foreground"> · {slot(b)}</span>
                    </>
                  ),
                  action: go ? { label: tx('Bezahlt'), onClick: go } : undefined,
                };
              })}
              onItemClick={openBooking}
              empty={{
                text: next
                  ? tx`Alles bezahlt — nächste Buchung: ${personOf(next)}, ${slot(next)}`
                  : tx('Alles bezahlt.'),
              }}
            />
            <ChartWidget<EnrichedBuchungen>
              title={tx('Belegung je Raum')}
              rows={chartRows}
              dimension={{
                kind: 'category',
                accessor: r => raeumeMap.get(extractRecordId(r.data.fields.raum) ?? '')?.fields.bezeichnung,
                label: tx('Raum'),
              }}
              measure={{
                aggregate: 'sum',
                label: tx('Stunden'),
                value: r => r.data.fields.mietdauer_stunden ?? null,
                format: 'number',
              }}
              interaction={{
                mode: 'drill',
                onSegmentClick: seg => {
                  const first = seg.rowIds[0]?.split(':')[1];
                  if (first) openBooking(first);
                },
              }}
              footer={<>{countOf('buchungen', aktiv.length, appLabel('buchungen'))}</>}
            />
          </>
        }
      />

      {raumtafel}

      {crud.surfaces}
    </div>
  );
}

function lookupKeyOf(v: unknown): string | undefined {
  if (v && typeof v === 'object' && 'key' in v) return String((v as { key: unknown }).key);
  return typeof v === 'string' ? v : undefined;
}
