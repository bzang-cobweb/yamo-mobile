import { useSyncExternalStore } from 'react';

import { SubMenuSheet } from '@/features/auth/screens/ProfileSubMenuScreen';
import { FormSheet } from '@/features/form/components/FormSheet';
import { ListSheet } from '@/features/list/components/ListSheet';
import { MemberSheet } from '@/features/offer/components/MemberSheet';
import { showToast } from '@/shared/components/Toast';

import { closeServedSheet, formSheetLink, servedSheets, subscribeServedSheets } from './served';

/**
 * L'hôte des panneaux servis, posé une fois à la racine de l'app (contrat web 2026-12-19-ouverture-servie-partout) :
 * un formulaire, une liste, une page servie ou le profil d'un membre que le serveur sert `opens_in: sheet`, depuis un
 * écran qui ne sait pas l'ouvrir lui-même. Les panneaux s'empilent, le dernier par-dessus ; envoyé, le panneau se
 * ferme, le message s'affiche, et l'écran qui l'a ouvert est prévenu (`onDone`).
 */
export function ServedSheetHost() {
  const sheets = useSyncExternalStore(subscribeServedSheets, servedSheets);

  return (
    <>
      {sheets.map(({ id, target, onDone }) => {
        const close = () => closeServedSheet(id);
        const done = (message: string) => {
          closeServedSheet(id);
          showToast(message);
          onDone?.(message);
        };
        switch (target.kind) {
          case 'form':
            return <FormSheet key={id} link={formSheetLink(target)} onClose={close} onDone={done} testID="served-sheet-form" />;
          case 'list':
            return <ListSheet key={id} visible list={target.list} filter={target.filter} onClose={close} onDone={done} testID="served-sheet-list" />;
          case 'page':
            return <SubMenuSheet key={id} menu={target.page} onClose={close} onDone={done} />;
          case 'member':
            return <MemberSheet key={id} member={{ id: target.id, booking: target.booking }} onClose={close} />;
        }
      })}
    </>
  );
}
