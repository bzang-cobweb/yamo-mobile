import { Image } from 'expo-image';
import { router, useFocusEffect, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ActionIcon } from '@/shared/components/ActionIcon';
import { SubmitButton } from '@/features/form/components/DynamicForm';
import { FormSheet } from '@/features/form/components/FormSheet';
import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { DropdownMenu } from '@/shared/components/DropdownMenu';
import { useFixedFooter } from '@/shared/components/FixedFooterLayout';
import { PhotoCarousel } from '@/features/offer/components/PhotoCarousel';
import { ProgressBar } from '@/shared/components/ProgressBar';
import { STATUS_ON_IMAGE_LEFT, StatusTag } from '@/shared/components/StatusTag';
import { useI18n } from '@/shared/i18n/I18nContext';
import { showToast } from '@/shared/components/Toast';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { menuHref, ProfileMenuLinks } from '../components/ProfileMenuLinks';
import { useProfileSubMenu } from '../hooks/useProfileSubMenu';
import { profileFormService, profileSubmission } from '../services/ProfileFormService';
import type { ProfileSubMenu, ProfileSubMenuAction, ProfileSubMenuFooter, ProfileSubMenuHeader } from '../types';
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
  // Un sous-menu ouvert dans un panneau (« Statistiques », décision 2026-12-07-statistiques-en-panneau).
  const [sheetMenu, setSheetMenu] = useState<string | null>(null);
  // Le formulaire d'un bouton du bas ouvert dans un panneau (décision 2026-12-08-page-demande-boutons-en-panneau).
  const [sheetForm, setSheetForm] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return (
    <ProfileScreenShell
      title={submenu.data?.title ?? ''}
      subtitle={submenu.data?.subtitle ?? null}
      right={
        submenu.data?.bar_action || (submenu.data?.menu && submenu.data.menu.length > 0) ? (
          <View style={styles.barRight}>
            {submenu.data?.bar_action && <BarAction action={submenu.data.bar_action} />}
            {submenu.data?.menu && submenu.data.menu.length > 0 && <SubMenuActions actions={submenu.data.menu} title={submenu.data.title} onDone={() => void refetch()} />}
          </View>
        ) : undefined
      }>
      {submenu.data === undefined ? (
        <ActivityIndicator testID="profile-submenu-loading" />
      ) : (
        <View style={styles.content}>
          {submenu.data.header && <SubMenuHeader header={submenu.data.header} />}
          <ProfileMenuLinks items={submenu.data.data} onOpenSheet={setSheetMenu} onOpenForm={setSheetForm} />
          {submenu.data.footer && <SubMenuFooterButton footer={submenu.data.footer} onDone={() => void refetch()} onSheet={setSheetForm} onMenuSheet={setSheetMenu} />}
        </View>
      )}
      {sheetMenu !== null && (
        <SubMenuSheet
          menu={sheetMenu}
          onClose={() => setSheetMenu(null)}
          onDone={(message) => {
            setSheetMenu(null);
            showToast(message);
            void refetch();
          }}
        />
      )}
      {/* Envoyé : le panneau se ferme, le message s'affiche, la page se recharge. */}
      <FormSheet
        link={sheetForm}
        onClose={() => setSheetForm(null)}
        onDone={(message) => {
          setSheetForm(null);
          // Relue ; si elle n'existe plus (« Supprimer le pack », décision web 2026-12-15-page-pack), retour à l'écran
          // précédent, qui affiche le message.
          void refetch().then((result) => {
            if (result.isError) {
              backWithNotice(message);

              return;
            }
            showToast(message);
          });
        }}
        testID="profile-submenu-form-sheet"
      />
    </ProfileScreenShell>
  );
}

/**
 * Un sous-menu servi dans un panneau, à sa hauteur maximale : son titre dans la barre, ses lignes dessous, qui défilent
 * (décisions 2026-12-07-statistiques-en-panneau et 2026-12-07-statistiques-panneau-hauteur-max).
 */
function SubMenuSheet({ menu, onClose, onDone }: { menu: string; onClose: () => void; onDone: (message: string) => void }) {
  const submenu = useProfileSubMenu(menu);
  // Le formulaire de son bouton du bas, par-dessus (« Confirmer » des conflits, décision 2026-12-08-accepter-conflits-en-panneau).
  const [sheetForm, setSheetForm] = useState<string | null>(null);
  const fit = submenu.data?.fit_content === true;

  return (
    <BottomSheet visible title={submenu.data?.title ?? ''} subtitle={submenu.data?.subtitle ?? null} onClose={onClose} fitContent={fit} testID="profile-submenu-sheet">
      <ScrollView style={fit ? undefined : styles.sheetScroll} contentContainerStyle={styles.sheet}>
        {/* Ses formulaires servis en panneau, par-dessus (« Accepter », « Refuser » d'une invitation reçue) ; vers un autre
            écran, il se ferme d'abord (décision web 2026-12-13-invitation-recue-en-panneau). */}
        {submenu.data === undefined ? <ActivityIndicator testID="profile-submenu-sheet-loading" /> : <ProfileMenuLinks items={submenu.data.data} onOpenForm={setSheetForm} onLeave={onClose} />}
        {/* Son bouton servi, sous ses lignes (pas dans la barre fixe de la page). */}
        {submenu.data?.footer && <SubMenuFooterButton footer={submenu.data.footer} onDone={() => undefined} onSheet={setSheetForm} inline />}
      </ScrollView>
      <FormSheet link={sheetForm} onClose={() => setSheetForm(null)} onDone={onDone} testID="profile-submenu-sheet-form-sheet" />
    </BottomSheet>
  );
}

/**
 * L'en-tête servi, présenté comme le profil (décision 2026-12-05-page-partenaire) : l'image ronde au centre, le titre,
 * une ligne grise, puis les pastilles, avant les liens.
 */
function SubMenuHeader({ header }: { header: ProfileSubMenuHeader }) {
  const theme = useTheme();
  const href = header.link ? menuHref(header.link) : null;
  const rounded = header.image_shape === 'rounded';
  // Un logo, entier, dans un carré aux coins arrondis et bordé (la page d'un partenaire, décision web
  // 2026-12-14-page-partenaire-logo-carre).
  const square = header.image_shape === 'square';
  const shape = square ? [styles.squareImage, { borderColor: theme.backgroundSelected }] : rounded ? styles.roundedImage : styles.image;
  // Des photos servies : le carrousel de la fiche, sur toute la largeur de l'en-tête, qui ouvre la galerie.
  const [photosWidth, setPhotosWidth] = useState(0);
  const photos = header.photos ?? [];
  // Sans photos, la pastille de la photo rejoint les autres, en tête.
  const tags = [...(photos.length === 0 && header.image_tag ? [header.image_tag] : []), ...(header.tags ?? [])];

  return (
    <View style={styles.header} testID="profile-submenu-header">
      {photos.length > 0 ? (
        <View style={styles.photos} onLayout={(event) => setPhotosWidth(event.nativeEvent.layout.width)} testID="profile-submenu-header-photos">
          {photosWidth > 0 && <PhotoCarousel photos={photos} gallery={header.gallery ?? undefined} width={photosWidth} />}
          {header.image_tag && <StatusTag tag={header.image_tag} style={STATUS_ON_IMAGE_LEFT} testID="profile-submenu-header-image-tag" />}
        </View>
      ) : header.image ? (
        <Image source={{ uri: header.image }} contentFit={rounded ? 'cover' : 'contain'} style={[shape, !square && { backgroundColor: theme.backgroundElement }]} testID="profile-submenu-header-image" />
      ) : (
        // Sans image, sa place avec l'icône d'image manquante, comme une carte sans logo (décision 2026-12-05-page-partenaire-logo).
        header.image_placeholder && (
          <View style={[shape, styles.emptyImage, { borderColor: theme.backgroundSelected }]} testID="profile-submenu-header-image-empty">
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
      {/* Au style du titre des formulaires (18, gras), comme celui des panneaux d'avis (décision 2026-12-10-avis-photo-et-regle). */}
      {header.title ? (
        <ThemedText style={[styles.title, styles.centered]} testID="profile-submenu-header-title">
          {header.title}
        </ThemedText>
      ) : null}
      {header.progress && (
        <View style={styles.progress}>
          <ProgressBar value={header.progress.value} label={header.progress.label} tone={header.progress.tone} testID="profile-submenu-header-progress" />
        </View>
      )}
      {header.subtitle && (
        <ThemedText themeColor="textSecondary" style={styles.centered} numberOfLines={header.subtitle_lines ?? 2} testID="profile-submenu-header-subtitle">
          {header.subtitle}
        </ThemedText>
      )}
      {tags.length > 0 && (
        <View style={styles.tags}>
          {tags.map((tag, index) => (
            <StatusTag key={`${tag.label}-${index}`} tag={tag} testID={`profile-submenu-header-tag-${index}`} />
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * Lance une entrée servie d'un sous-menu (le menu ⋮, le bouton du bas) : un formulaire (`form`), un écran (`link`), ou,
 * après sa confirmation, sa demande ; `back` revient à l'écran précédent avec le message, sinon le message et la page
 * relue. Renvoie `null` pour une entrée que l'app ne sait pas faire.
 */
function useServedEntry(onDone: () => void, onSheet?: (link: string) => void, onMenuSheet?: (menu: string) => void) {
  const { t } = useI18n();

  async function send(entry: ProfileSubMenuAction | ProfileSubMenuFooter) {
    const submission = profileSubmission(entry);
    if (submission === null) {
      return;
    }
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
    }
  }

  /** Un sous-menu à ouvrir en panneau, si l'écran sait le faire. */
  function sheetMenu(entry: ProfileSubMenuAction | ProfileSubMenuFooter): string | null {
    return 'menu' in entry && entry.menu && 'opens_in' in entry && entry.opens_in === 'sheet' && onMenuSheet ? entry.menu : null;
  }

  function knows(entry: ProfileSubMenuAction | ProfileSubMenuFooter): boolean {
    return Boolean(('form' in entry && entry.form) || entry.link) || sheetMenu(entry) !== null || profileSubmission(entry) !== null;
  }

  function run(entry: ProfileSubMenuAction | ProfileSubMenuFooter) {
    // Un sous-menu dans un panneau (décision 2026-12-08-accepter-conflits-en-panneau).
    const menu = sheetMenu(entry);
    if (menu !== null && onMenuSheet) {
      onMenuSheet(menu);

      return;
    }
    if ('form' in entry && entry.form) {
      // Un formulaire servi en panneau (décision 2026-12-08-page-demande-boutons-en-panneau).
      if ('opens_in' in entry && entry.opens_in === 'sheet' && onSheet) {
        onSheet(`/profile/${encodeURIComponent(entry.form)}${entry.record ? `?record=${encodeURIComponent(entry.record)}` : ''}`);

        return;
      }
      router.push({ pathname: '/profile/[form]', params: { form: entry.form, ...(entry.record ? { record: entry.record } : {}) } });

      return;
    }
    if (entry.link) {
      router.push(entry.link as Href);

      return;
    }
    if (!entry.confirm) {
      void send(entry);

      return;
    }
    Alert.alert(entry.confirm, undefined, [
      { text: t('list.cancel'), style: 'cancel' },
      { text: entry.label, style: entry.destructive ? 'destructive' : 'default', onPress: () => void send(entry) },
    ]);
  }

  return { knows, run };
}

/**
 * Le bouton servi en bas, plein, fixé dans la barre du bas comme le bouton d'envoi d'un formulaire (« Prolonger » d'un
 * partenaire, décision 2026-12-05-page-partenaire-prolonger), rouge s'il est destructif ; sans barre fixe, sous les liens.
 */
function SubMenuFooterButton({
  footer,
  onDone,
  onSheet,
  onMenuSheet,
  inline = false,
}: {
  footer: ProfileSubMenuFooter;
  onDone: () => void;
  onSheet?: (link: string) => void;
  /** Ouvrir un sous-menu servi `opens_in: 'sheet'` dans un panneau. */
  onMenuSheet?: (menu: string) => void;
  /** Dans un panneau : sous les lignes, jamais dans la barre fixe de la page. */
  inline?: boolean;
}) {
  const { knows, run } = useServedEntry(onDone, onSheet, onMenuSheet);
  const known = knows(footer);
  // Le second bouton servi, à gauche, s'il est connu (décision 2026-12-07-page-demande).
  const secondary = footer.secondary && knows(footer.secondary) ? footer.secondary : null;
  const pageLayout = useFixedFooter();
  const layout = inline ? null : pageLayout;
  const footerId = useId();
  // La dernière version des entrées, pour les boutons de la barre.
  const runRef = useRef<() => void>(() => undefined);
  const runSecondaryRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    runRef.current = () => run(footer);
    runSecondaryRef.current = () => {
      if (footer.secondary) {
        run(footer.secondary);
      }
    };
  });

  const buttons = (
    <FooterButtons
      label={footer.label}
      destructive={footer.destructive === true}
      onPress={() => runRef.current()}
      secondary={secondary ? { label: secondary.label, destructive: secondary.destructive === true, onPress: () => runSecondaryRef.current() } : null}
    />
  );

  // Avant que l'écran soit peint : les boutons dans la barre fixe du bas ; en partant, il la rend.
  useLayoutEffect(() => {
    if (layout === null || !known) {
      return;
    }
    layout.set(footerId, buttons);
    // `buttons` change à chaque rendu : ses libellés et le second bouton suffisent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, footerId, footer.label, footer.destructive, known, secondary?.label, secondary?.destructive]);
  useLayoutEffect(() => () => layout?.set(footerId, null), [layout, footerId]);

  if (!known || layout) {
    return null;
  }

  return <View style={styles.footer}>{buttons}</View>;
}

/** Le bouton du bas, et le second à sa gauche s'il y en a un : bordé, en rouge s'il est destructif. */
function FooterButtons({
  label,
  destructive,
  onPress,
  secondary,
}: {
  label: string;
  destructive: boolean;
  onPress: () => void;
  secondary: { label: string; destructive: boolean; onPress: () => void } | null;
}) {
  const theme = useTheme();
  const primary = <SubmitButton label={label} busy={false} submitting={false} destructive={destructive} onPress={onPress} testID="profile-submenu-footer" />;
  if (secondary === null) {
    return primary;
  }
  const color = secondary.destructive ? ERROR_COLOR : theme.primary;

  return (
    <View style={styles.footerRow}>
      <Pressable
        accessibilityRole="button"
        onPress={secondary.onPress}
        style={({ pressed }) => [styles.secondary, { borderColor: color }, pressed && styles.pressed]}
        testID="profile-submenu-footer-secondary">
        <ThemedText type="smallBold" style={{ color }}>
          {secondary.label}
        </ThemedText>
      </Pressable>
      <View style={styles.half}>{primary}</View>
    </View>
  );
}

/**
 * Le menu ⋮ servi de la barre du haut (décision 2026-12-05-page-partenaire-menu) : chaque entrée ouvre un écran
 * (`link`), ou, après sa confirmation, envoie sa demande ; `back` revient à l'écran précédent avec le message, sinon le
 * message et la page relue. En rouge si elle est destructive. Une entrée que l'app ne sait pas faire est ignorée.
 */
/**
 * L'icône servie dans la barre du haut (« Discussion » d'une demande, décision 2026-12-08-discussion-dans-la-barre) : une
 * pastille ronde comme le menu ⋮, qui fait ce que le serveur décrit (son lien, un formulaire, un envoi : `ActionIcon`,
 * décision web 2026-12-15-composant-icone-action) ; ses non lues en pastille de couleur.
 */
function BarAction({ action }: { action: NonNullable<ProfileSubMenu['bar_action']> }) {
  const theme = useTheme();
  const badge = action.badge && action.badge > 0 ? action.badge : null;

  return (
    <ActionIcon
      action={action}
      accessibilityLabel={badge ? `${action.label} (${badge})` : action.label}
      style={({ pressed }) => [styles.barAction, { backgroundColor: theme.background, shadowColor: theme.text }, pressed && styles.pressed]}
      testID={`profile-submenu-bar-${action.key}`}>
      <SymbolView name={{ ios: action.icon.ios as SFSymbol, android: action.icon.android as never, web: action.icon.android as never }} size={18} tintColor={theme.text} />
      {badge && (
        <View style={[styles.barBadge, { backgroundColor: theme.primary }]} testID={`profile-submenu-bar-${action.key}-badge`}>
          <ThemedText type="smallBold" style={[styles.barBadgeText, { color: theme.background }]}>
            {badge > 99 ? '99+' : String(badge)}
          </ThemedText>
        </View>
      )}
    </ActionIcon>
  );
}

function SubMenuActions({ actions, title, onDone }: { actions: ProfileSubMenuAction[]; title: string; onDone: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { knows, run } = useServedEntry(onDone);
  const known = actions.filter(knows);

  if (known.length === 0) {
    return null;
  }

  return (
    <DropdownMenu
      entries={known.map((action) => ({
        key: action.key,
        label: action.label,
        danger: action.destructive === true,
        onPress: () => {
          setOpen(false);
          run(action);
        },
      }))}
      open={open}
      onOpenChange={setOpen}
      accessibilityLabel={`${t('list.actions')} ${title}`}
      testID="profile-submenu-menu"
    />
  );
}

const styles = StyleSheet.create({
  footer: { marginTop: Spacing.two },
  // L'icône de la barre et le menu ⋮, côte à côte (décision 2026-12-08-discussion-dans-la-barre).
  barRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  barAction: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  barBadge: { position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  barBadgeText: { fontSize: 11, lineHeight: 14 },
  // Le contenu du panneau d'un sous-menu (décision 2026-12-07-statistiques-en-panneau).
  sheet: { padding: Spacing.four },
  sheetScroll: { flex: 1 },
  // Deux boutons côte à côte, de même largeur (décision 2026-12-07-page-demande).
  footerRow: { flexDirection: 'row', gap: Spacing.three, alignItems: 'stretch' },
  half: { flex: 1 },
  secondary: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.three, borderRadius: 12, borderWidth: 1 },
  pressed: { opacity: 0.6 },
  content: { gap: Spacing.three },
  header: { alignItems: 'center', gap: Spacing.one },
  image: { width: 72, height: 72, borderRadius: 36, marginBottom: Spacing.one },
  roundedImage: { width: 160, height: 107, borderRadius: 8, marginBottom: Spacing.one },
  // Toute la largeur, aux coins arrondis comme la photo seule.
  photos: { alignSelf: 'stretch', borderRadius: 8, overflow: 'hidden', marginBottom: Spacing.one },
  squareImage: { width: 96, height: 96, borderRadius: 12, borderWidth: 1, overflow: 'hidden', marginBottom: Spacing.one },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  emptyImage: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center' },
  // La barre de progression, entre le titre et sa ligne, de la largeur des liens dessous.
  progress: { width: '100%', paddingVertical: Spacing.two },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.one, marginTop: Spacing.one },
});
