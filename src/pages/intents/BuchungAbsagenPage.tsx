/**
 * Buchung absagen — 2-Schritt-Ablauf.
 * Steps: 1) Aktive Buchung auswählen → 2) Absage bestätigen.
 * Reads: buchungen (aktive, mit Raumname). Writes: buchungen (status = abgesagt, via useBuchungAbsagenFlow).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup, fieldDate } from '@/lib/journey';
import { useBuchungAbsagenFlow } from '@/lib/journey/flows/BuchungAbsagen';
import { tx } from '@/i18n';

function shortDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return iso;
  }
}

export default function BuchungAbsagenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungAbsagenFlow({
    steps: { buchungen: 1 },
    items: {
      buchungen: (b, ctx) => {
        const name = `${fieldText(b, 'vorname')} ${fieldText(b, 'nachname')}`.trim();
        const von = shortDate(fieldDate(b, 'beginn'));
        const bis = shortDate(fieldDate(b, 'ende'));
        const raum = ctx.ref('raum') ?? tx('Ohne Raum');
        return {
          id: b.id,
          title: name || tx('Ohne Namen'),
          subtitle: tx`${raum} · ${von} – ${bis}`,
          status: fieldLookup(b, 'status') ?? undefined,
        };
      },
    },
    where: {
      buchungen: b => fieldLookup(b, 'status')?.key !== 'abgesagt',
    },
  });

  const pick = flow.pick('buchungen');
  const picked = pick.selectedId ? flow.picks.buchungen.recordOf(pick.selectedId) : undefined;

  return (
    <IntentWizardShell
      title={tx('Buchung absagen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine aktive Buchung absagen und die Zeit im Raum wieder freigeben.'),
        needs: [tx('Name oder Anlass der Buchung')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche aktive Buchung soll abgesagt werden?')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...pick}
          searchPlaceholder={tx('Name oder Anlass …')}
          emptyText={tx('Es gibt keine aktive Buchung, die abgesagt werden könnte.')}
        />
      </WizardStep>
      <WizardStep label={tx('Prüfen')} description={tx('Prüfe die Buchung und bestätige die Absage.')}>
        {!pick.selectedId ? (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        ) : (
          !flow.submit.done && (
            <SummaryStep
              forms={flow.formList}
              submit={flow.submit}
              items={[{ key: 'status', label: tx('Neuer Status'), value: tx('Abgesagt') }]}
              confirmLabel={tx('Buchung absagen')}
              whatHappensNext={tx('Die Buchung wird als abgesagt markiert. Der Raum ist in dieser Zeit wieder frei.')}
            />
          )
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          title={tx('Buchung abgesagt')}
          facts={[
            { label: tx('Status'), value: fieldLookup(flow.submit.result.primary, 'status')?.label ?? tx('Abgesagt') },
            { label: tx('Raum'), value: (picked && flow.picks.buchungen.refLabel(picked, 'raum')) || '—' },
            { label: tx('Beginn'), value: shortDate(fieldDate(flow.submit.result.primary, 'beginn')) || '—' },
          ]}
          whatHappensNext={tx('Der Raum ist für diese Zeit wieder frei. Bei einer bezahlten Buchung erfasst du die Erstattung als Zahlung.')}
          next={[
            { label: tx('Weitere Buchung absagen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Zahlung erfassen'), href: '#/intents/zahlung-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
