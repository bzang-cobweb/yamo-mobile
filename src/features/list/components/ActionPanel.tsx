import type { ReactElement } from 'react';

import { OfferReviewsList } from '@/features/offer/components/OfferReviewsList';
import { ServedFormPanel } from '@/features/form/components/ServedFormPanel';
import { PartnerMembers } from '@/features/partner/components/PartnerMembers';
import { PartnerStatisticsPanel } from '@/features/partner/components/PartnerStatistics';

/**
 * Les panneaux qu'une action de carte peut ouvrir, par leur nom servi (décision 2026-11-27-action-panneau) : chacun reçoit
 * l'enregistrement montré. Un nom inconnu de cette version de l'app : rien.
 */
const PANELS: Record<string, (record: string, onDone?: () => void) => ReactElement> = {
  'offer.reviews': (record) => <OfferReviewsList offer={record} bare />,
  'partner.members': (record) => <PartnerMembers id={record} />,
  // Un formulaire servi, l'enregistrement étant son lien (`/forms/partner.member?record=12.5`) : le panneau d'un membre
  // depuis la liste des membres (décision 2026-12-05-membre-formulaire-servi).
  form: (record, onDone) => <ServedFormPanel link={record} onDone={onDone} />,
  // Le même à la hauteur maximale : un avis à lire, son lien « Signaler » et « Répondre » (contrat web
  // 2027-01-01-signaler-un-avis).
  'form.full': (record, onDone) => <ServedFormPanel link={record} fit={false} onDone={onDone} />,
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

/**
 * Les panneaux à la hauteur de leur contenu, comme le panneau d'un membre dans son fil ; les autres (une liste qui défile,
 * les avis), à taille maximale (décision 2026-12-05-panneau-membre-hauteur).
 */
const FIT_PANELS = new Set(['form']);

/** Ce panneau s'ouvre-t-il à la hauteur de son contenu ? */
export function fitsPanel(name: string): boolean {
  return FIT_PANELS.has(name);
}

/** L'app sait-elle ouvrir ce panneau ? */
export function knowsPanel(name: string): boolean {
  return name in PANELS;
}
