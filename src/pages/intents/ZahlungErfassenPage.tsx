/**
 * Zahlung erfassen — 2-Schritt-Wizard.
 * Steps: 1) Aktive Buchung mit offener Zahlung auswählen → 2) Zahlung als bezahlt markieren (Prüfen & bestätigen).
 * Reads: buchungen. Writes: buchungen (zahlung_status = bezahlt, update).
 * Composes: IntentWizardShell, WizardStep, EntitySelectStep, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup, fieldNumber, fieldDate } from '@/lib/journey';
import { useZahlungErfassenFlow } from '@/lib/journey/flows/ZahlungErfassen';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { tx } from '@/i18n';

export default function ZahlungErfassenPage() {
  const [step, setStep] = useState(1);
  const flow = useZahlungErfassenFlow({
    steps: { buchungen: 1 },
    items: {
      buchungen: (b, ctx) => {
        const name = `${fieldText(b, 'vorname')} ${fieldText(b, 'nachname')}`.trim();
        const beginn = fieldDate(b, 'beginn');
        const preis = fieldNumber(b, 'mietpreis');
        const raum = ctx.ref('raum');
        const parts = [raum, beginn ? formatDate(beginn) : undefined, preis != null ? formatCurrency(preis) : undefined];
        return {
          id: b.id,
          title: name || tx('Ohne Namen'),
          subtitle: parts.filter(Boolean).join(' · '),
          status: fieldLookup(b, 'zahlung_status') ?? undefined,
        };
      },
    },
    where: {
      buchungen: b =>
        fieldLookup(b, 'status')?.key !== 'abgesagt' && fieldLookup(b, 'zahlung_status')?.key === 'offen',
    },
  });

  return (
    <IntentWizardShell
      title={tx('Zahlung erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine aktive Buchung als bezahlt markieren.'),
        needs: [tx('Name oder Verein der buchenden Person')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche Buchung wurde bezahlt?')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...flow.pick('buchungen')}
          searchPlaceholder={tx('Name oder Anlass …')}
          emptyText={tx('Keine aktive Buchung mit offener Zahlung gefunden.')}
        />
      </WizardStep>
      <WizardStep
        label={tx('Zahlung markieren')}
        description={tx('Prüfe die Buchung und bestätige die Zahlung.')}
        needs={['buchungen']}
      >
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'zahlung_status', label: tx('Zahlungsstatus'), value: tx('Bezahlt') }]}
            whatHappensNext={tx('Die Buchung wird als bezahlt gekennzeichnet. Du kannst das danach rückgängig machen.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          next={[
            { label: tx('Buchung absagen'), href: '#/intents/buchung-absagen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
