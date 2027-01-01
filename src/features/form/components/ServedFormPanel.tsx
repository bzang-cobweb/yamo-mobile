import { StyleSheet } from 'react-native';

import { ProfileForm } from '@/features/auth/screens/ProfileFormScreen';
import { profileContentStyle } from '@/features/auth/utils/profile-content-style';
import { FixedFooterLayout } from '@/shared/components/FixedFooterLayout';
import { showToast } from '@/shared/components/Toast';
import { Spacing } from '@/shared/theme/theme';

import { formLink } from './FormSheet';

/**
 * Un formulaire servi dans le panneau d'une action de liste (décision 2026-12-05-membre-formulaire-servi) : son lien
 * (`/forms/partner.member?record=12.5`), à la hauteur de son contenu, ou maximale (`fit` à faux) ; envoyé, le message, puis `onDone` (l'écran ferme
 * le panneau). Un lien qui n'est pas celui d'un formulaire : rien.
 */
export function ServedFormPanel({ link, fit = true, onDone }: { link: string; fit?: boolean; onDone?: () => void }) {
  const target = formLink(link);
  if (target === null) {
    return null;
  }

  return (
    <FixedFooterLayout contentStyle={styles.content} fit={fit} testID="served-form-panel">
      <ProfileForm
        form={target.form}
        record={target.record}
        onDone={({ message }) => {
          if (message) {
            showToast(message);
          }
          onDone?.();
        }}
      />
    </FixedFooterLayout>
  );
}

const styles = StyleSheet.create({
  content: { ...profileContentStyle, gap: Spacing.three },
});
