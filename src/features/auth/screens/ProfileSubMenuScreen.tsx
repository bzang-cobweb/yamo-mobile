import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { SubmitButton } from '@/features/form/components/DynamicForm';
import { useFixedFooter } from '@/shared/components/FixedFooterLayout';
import { StatusTag } from '@/shared/components/StatusTag';
import { useI18n } from '@/shared/i18n/I18nContext';
import { showToast } from '@/shared/components/Toast';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { menuHref, ProfileMenuLinks } from '../components/ProfileMenuLinks';
import { useProfileSubMenu } from '../hooks/useProfileSubMenu';
import { profileFormService, profileSubmission } from '../services/ProfileFormService';
import type { ProfileSubMenuFooter, ProfileSubMenuHeader } from '../types';
import { backWithNotice } from '../utils/profile-notice';
import { ProfileScreenShell } from './ProfileFormScreen';

/**
 * Un sous-menu du profil (`/profile/menu/[menu]`, décision 2026-11-27-menu-profil-icones-sous-menus) : son titre dans
 * l'en-tête, ses liens servis par l'API, chacun avec son icône ; rechargé à chaque retour (un libellé « Ajouter »
 * devient « Changer »).
 */
export function ProfileSubMenuScreen({ menu }: { menu: string }) {
  const submenu = useProfileSubMenu(menu);
  const { refetch } = submenu;

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return (
    <ProfileScreenShell title={submenu.data?.title ?? ''}>
      {submenu.data === undefined ? (
        <ActivityIndicator testID="profile-submenu-loading" />
      ) : (
        <View style={styles.content}>
          {submenu.data.header && <SubMenuHeader header={submenu.data.header} />}
          <ProfileMenuLinks items={submenu.data.data} />
          {submenu.data.footer && <SubMenuFooterButton footer={submenu.data.footer} onDone={() => void refetch()} />}
        </View>
      )}
    </ProfileScreenShell>
  );
}

/**
 * L'en-tête servi, présenté comme le profil (décision 2026-12-05-page-partenaire) : l'image ronde au centre, le titre,
 * une ligne grise, puis les pastilles, avant les liens.
 */
function SubMenuHeader({ header }: { header: ProfileSubMenuHeader }) {
  const theme = useTheme();
  const href = header.link ? menuHref(header.link) : null;

  return (
    <View style={styles.header} testID="profile-submenu-header">
      {header.image ? (
        <Image source={{ uri: header.image }} contentFit="contain" style={[styles.image, { backgroundColor: theme.backgroundElement }]} testID="profile-submenu-header-image" />
      ) : (
        // Sans image, sa place avec l'icône d'image manquante, comme une carte sans logo (décision 2026-12-05-page-partenaire-logo).
        header.image_placeholder && (
          <View style={[styles.image, styles.emptyImage, { borderColor: theme.backgroundSelected }]} testID="profile-submenu-header-image-empty">
            <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} size={28} tintColor={theme.textSecondary} />
          </View>
        )
      )}
      {/* Sous l'image, son lien (« Modifier le logo »), comme sous la photo du profil. */}
      {header.link && href && (
        <Pressable accessibilityRole="button" onPress={() => router.push(href)} hitSlop={8} testID="profile-submenu-header-link">
          <ThemedText type="linkPrimary">{header.link.label}</ThemedText>
        </Pressable>
      )}
      <ThemedText type="smallBold" style={styles.centered} testID="profile-submenu-header-title">
        {header.title}
      </ThemedText>
      {header.subtitle && (
        <ThemedText themeColor="textSecondary" style={styles.centered} numberOfLines={header.subtitle_lines ?? 2} testID="profile-submenu-header-subtitle">
          {header.subtitle}
        </ThemedText>
      )}
      {header.tags && header.tags.length > 0 && (
        <View style={styles.tags}>
          {header.tags.map((tag, index) => (
            <StatusTag key={`${tag.label}-${index}`} tag={tag} testID={`profile-submenu-header-tag-${index}`} />
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * Le bouton servi en bas, plein, rouge s'il est destructif (« Supprimer » d'un partenaire, décision
 * 2026-12-05-page-partenaire-supprimer) : après sa confirmation, l'envoi ; `back` revient à l'écran précédent avec le
 * message, sinon le message et la page rechargée. Un envoi que l'app ne sait pas faire : pas de bouton.
 */
function SubMenuFooterButton({ footer, onDone }: { footer: ProfileSubMenuFooter; onDone: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const submission = profileSubmission(footer);
  const known = submission !== null;
  const layout = useFixedFooter();
  const footerId = useId();
  // La dernière version de `press` (elle lit l'état courant), pour le bouton de la barre.
  const pressRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    pressRef.current = press;
  });

  // Avant que l'écran soit peint : le bouton dans la barre fixe du bas ; en partant, il la rend.
  useLayoutEffect(() => {
    if (layout === null || !known) {
      return;
    }
    layout.set(footerId, <SubmitButton label={footer.label} busy={busy} submitting={busy} destructive={footer.destructive === true} onPress={() => pressRef.current()} testID="profile-submenu-footer" />);
  }, [layout, footerId, footer.label, footer.destructive, busy, known]);
  useLayoutEffect(() => () => layout?.set(footerId, null), [layout, footerId]);

  if (submission === null) {
    return null;
  }

  async function send() {
    if (submission === null) {
      return;
    }
    setBusy(true);
    try {
      await profileFormService.submit(submission, {});
      if (submission.success.action === 'back') {
        backWithNotice(submission.success.message);

        return;
      }
      showToast(submission.success.message);
      onDone();
    } catch {
      showToast(t('error.unknown'), 'danger');
    } finally {
      setBusy(false);
    }
  }

  function press() {
    if (!footer.confirm) {
      void send();

      return;
    }
    Alert.alert(footer.confirm, undefined, [
      { text: t('list.cancel'), style: 'cancel' },
      { text: footer.label, style: footer.destructive ? 'destructive' : 'default', onPress: () => void send() },
    ]);
  }

  const button = <SubmitButton label={footer.label} busy={busy} submitting={busy} destructive={footer.destructive === true} onPress={press} testID="profile-submenu-footer" />;

  // Un bouton plein, rouge s'il est destructif, fixé en bas de l'écran comme le bouton d'envoi d'un formulaire (décision
  // 2026-12-05-page-partenaire-supprimer) ; sans barre fixe, sous les liens.
  return layout ? null : <View style={styles.footer}>{button}</View>;
}

const styles = StyleSheet.create({
  footer: { marginTop: Spacing.two },
  content: { gap: Spacing.three },
  header: { alignItems: 'center', gap: Spacing.one },
  image: { width: 72, height: 72, borderRadius: 36, marginBottom: Spacing.one },
  emptyImage: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.one, marginTop: Spacing.one },
});
