import { BottomSheet } from '@/shared/components/BottomSheet';
import { useI18n } from '@/shared/i18n/I18nContext';

import { FilterForm } from '../screens/FilterScreen';

/**
 * Les filtres d'une liste dans le panneau qui monte du bas (décisions 2026-11-25-filtres-en-panneau et
 * 2026-11-26-bottom-sheet) : les champs qui défilent, puis « Effacer » et « Appliquer ». Les champs repartent des
 * filtres en cours à chaque ouverture.
 */
export function FilterSheet({ list, visible, onClose, subtitle = null }: { list: string; visible: boolean; onClose: () => void; subtitle?: string | null }) {
  const { t } = useI18n();

  return (
    // Sous « Filtres », le titre servi d'une liste privée (décision web 2026-12-18-filtres-sous-titre-liste).
    <BottomSheet visible={visible} title={t('list.filters')} subtitle={subtitle} onClose={onClose} testID="filter-sheet">
      {/* Monté à l'ouverture seulement : les champs partent des filtres en cours. */}
      {visible && <FilterForm list={list} onDone={onClose} />}
    </BottomSheet>
  );
}
