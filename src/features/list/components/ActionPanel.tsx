import type { ReactElement } from 'react';

import { OfferReviewsList } from '@/features/offer/components/OfferReviewsList';
import { PartnerMemberPanel, PartnerMembers } from '@/features/partner/components/PartnerMembers';
import { PartnerStatisticsPanel } from '@/features/partner/components/PartnerStatistics';

/**
 * Les panneaux qu'une action de carte peut ouvrir, par leur nom servi (décision 2026-11-27-action-panneau) : chacun reçoit
 * l'enregistrement montré. Un nom inconnu de cette version de l'app : rien.
 */
const PANELS: Record<string, (record: string, onDone?: () => void) => ReactElement> = {
  'offer.reviews': (record) => <OfferReviewsList offer={record} bare />,
  'partner.members': (record) => <PartnerMembers id={record} />,
  // Un membre, depuis la liste servie des membres (« 12.5 », décision 2026-12-05-membres-panneau).
  'partner.member': (record, onDone) => <PartnerMemberPanel record={record} onDone={onDone} />,
  'partner.statistics': (record) => <PartnerStatisticsPanel id={record} />,
};

/**
 * Le contenu du panneau `name`, pour l'enregistrement `record` ; `null` pour un nom inconnu. `onDone` : le panneau a fini
 * (un membre retiré), l'écran le ferme.
 */
export function ActionPanel({ name, record, onDone }: { name: string; record: string; onDone?: () => void }) {
  const panel = PANELS[name];

  return panel ? panel(record, onDone) : null;
}

/** L'app sait-elle ouvrir ce panneau ? */
export function knowsPanel(name: string): boolean {
  return name in PANELS;
}
