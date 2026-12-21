import { useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/features/auth/components/Avatar';
import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { CONTACT_LINK } from '@/features/notification/components/SummaryLines';
import { ApiError, NetworkError } from '@/shared/api/errors';
import { BackHeader } from '@/shared/components/BackHeader';
import { useI18n } from '@/shared/i18n/I18nContext';
import { BackStackProvider } from '@/shared/navigation/BackStack';
import { formSheetLink, openServed } from '@/shared/navigation/served';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { OfferCarousel } from '../components/OfferCarousel';
import type { MemberProfile } from '../types';
import { useMember } from '../hooks/useMember';
import { AVATAR_NAME_STYLE } from '@/features/form/components/FormAvatarHeader';

/**
 * La page publique d'un membre (décision 2026-11-19-page-membre) :
 * - sa photo, son nom, « Membre depuis » ;
 * - sa présentation ;
 * - ses informations (ville, séjours) ;
 * - ses biens, en carrousel comme l'accueil (décision 2026-12-07-afficher-mes-biens).
 *
 * Tout est servi par l'API, jamais ses coordonnées.
 */
export function MemberScreen({ id }: { id: string }) {
  const { t } = useI18n();
  const query = useMember(id);
  const member = query.data;
  const gone = query.error instanceof ApiError && query.error.status === 404;
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <BackStackProvider>
          <BackHeader title={member?.title ?? ''} />
          {query.isPending ? (
            <View style={styles.center}>
              <ActivityIndicator testID="member-loading" />
            </View>
          ) : query.isError || !member ? (
            <View style={styles.center}>
              {gone ? (
                // Page qui ne s'ouvre plus (compte suspendu) : un texte, sans « Réessayer » (contrat
                // 2026-12-20-suspension-et-suite-des-signalements).
                <ThemedText themeColor="textSecondary" style={styles.centered} accessibilityRole="alert" testID="member-unavailable">
                  {t('member.unavailable')}
                </ThemedText>
              ) : (
                <>
                  <ThemedText style={styles.error} accessibilityRole="alert" testID="member-error">
                    {query.error instanceof NetworkError ? t('offline.message') : t('error.unknown')}
                  </ThemedText>
                  <Pressable accessibilityRole="button" testID="member-retry" onPress={() => query.refetch()}>
                    <ThemedText type="linkPrimary">{t('form.retry')}</ThemedText>
                  </Pressable>
                </>
              )}
            </View>
          ) : (
            <ScrollView contentContainerStyle={[styles.body, { maxWidth: MaxContentWidth / 2 }]}>
              <MemberProfileView member={member} withOffers />
            </ScrollView>
          )}
        </BackStackProvider>
      </SafeAreaView>
    </ThemedView>
  );
}

/**
 * Le profil d'un membre, le même sur sa page et dans un panneau (décision web 2026-12-12-profil-en-panneau) : sa photo,
 * sinon l'icône d'utilisateur, son nom, sa présentation, ses informations ; ses biens seulement avec `withOffers`.
 */
export function MemberProfileView({
  member,
  withOffers = false,
  openSheet,
  closeSheet,
}: {
  member: MemberProfile;
  withOffers?: boolean;
  /** Dans un panneau (celui d'un membre) : ses formulaires s'ouvrent par-dessus, dans la même fenêtre iOS. */
  openSheet?: (link: string) => void;
  /** Dans un panneau : le fermer avant d'ouvrir une page (« Voir le profil »), sinon il resterait par-dessus. */
  closeSheet?: () => void;
}) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  // Les liens servis ; une réponse plus ancienne n'a que « Signaler ».
  const links = member.links ?? (member.report ? [member.report] : []);
  const { width } = useWindowDimensions();
  // Deux cartes à l'écran, comme l'accueil (décision 2026-11-23-accueil-fleche-deux-cartes).
  const cardWidth = (Math.min(width, MaxContentWidth / 2) - 2 * Spacing.four - Spacing.two) / 2;

  return (
    <>
      <View style={styles.identity}>
        {/* Sans photo, l'icône d'utilisateur, plus ses initiales (décision web 2026-12-12-profil-en-panneau). */}
        <Avatar user={{ initials: '', avatar_url: member.photo }} size={96} />
        {/* Au style du nom des autres en-têtes (panneau d'un membre d'un partenaire, invitation), décision web
            2026-12-14-profil-nom-style. */}
        <ThemedText accessibilityRole="header" style={[styles.centered, AVATAR_NAME_STYLE]} testID="member-name">
          {member.name}
        </ThemedText>
        {member.since && (
          <ThemedText themeColor="textSecondary" style={styles.centered} testID="member-since">
            {member.since}
          </ThemedText>
        )}
      </View>
      <View style={[styles.facts, { borderColor: theme.backgroundSelected }]}>
        {member.facts.map((fact) => (
          <View key={fact.label} style={styles.fact} testID={`member-fact-${fact.label}`}>
            <ThemedText themeColor="textSecondary">{fact.label}</ThemedText>
            {fact.list || fact.link ? (
              // Une note qui mène à ses avis, là où le serveur le dit (décision web 2026-12-19-profil-notes-vers-les-avis).
              <Pressable
                accessibilityRole="link"
                // Un téléphone (`tel:`) s'appelle, servi à l'autre partie d'une réservation acceptée (décision web
                // 2026-12-19-telephone-sans-email) ; le reste s'ouvre là où le serveur le dit.
                onPress={() =>
                  fact.link && CONTACT_LINK.test(fact.link)
                    ? void Linking.openURL(fact.link)
                    : openServed({ link: fact.link ?? null, list: fact.list ?? null, filter: fact.filter ?? null, opens_in: fact.opens_in ?? null })
                }
                testID={`member-fact-${fact.label}-link`}>
                <ThemedText type="smallBold" themeColor="primary" >
                  {fact.value}
                </ThemedText>
              </Pressable>
            ) : (
              <ThemedText type="smallBold">{fact.value}</ThemedText>
            )}
          </View>
        ))}
      </View>
      {/* Sa description, sous ses informations, juste avant ses annonces (« mettre la description avant le carousel des
          annonces », décision web 2026-12-19-profil-description-avant-annonces). */}
      {member.description && <ThemedText testID="member-description">{member.description}</ThemedText>}
      {withOffers && member.offers && member.offers.items.length > 0 && (
        // Le carrousel va jusqu'aux bords de l'écran : sa propre marge, comme l'accueil.
        <View style={styles.offers}>
          <OfferCarousel
            title={member.offers.title}
            link={member.offers.link}
            items={member.offers.items}
            cardWidth={cardWidth}
            target={{ link: member.offers.link, list: member.offers.list ?? null, filter: member.offers.filter ?? null, opens_in: member.offers.opens_in ?? null }}
            testID="member-offers"
          />
        </View>
      )}
      {/* Les liens du bas, discrets, servis dans l'ordre : « Signaler » (ou « Voir mon signalement »), « Bloquer » (ou
          « Débloquer ») ; sans les connaître (contrats web 2026-12-20-signaler-un-membre et 2026-12-20-bloquer-un-membre).
          Envoyé : sa page et son panneau se rechargent. */}
      {links.length > 0 && (
        <View style={styles.links}>
          {links.map((link, index) => (
            <Pressable
              key={`${index}-${link.label}`}
              accessibilityRole="link"
              onPress={() => {
                // Une page (pas un panneau) depuis un panneau : le panneau se ferme d'abord.
                if (closeSheet && link.opens_in !== 'sheet') {
                  closeSheet();
                }
                openServed(
                  { link: link.link ?? null, form: link.form ?? null, record: link.record ?? null, opens_in: link.opens_in ?? null },
                  {
                    // Une seconde fenêtre iOS par-dessus le panneau bloquerait l'écran : le formulaire s'ouvre dans le sien.
                    sheet: openSheet
                      ? (target) => {
                          if (target.kind !== 'form') {
                            return false;
                          }
                          openSheet(formSheetLink(target));

                          return true;
                        }
                      : undefined,
                    onDone: () => void queryClient.invalidateQueries({ queryKey: ['member'] }),
                  },
                );
              }}
              style={styles.report}
              testID={`member-link-${index}`}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.reportText}>
                {link.label}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  error: { color: ERROR_COLOR },
  links: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: Spacing.four },
  report: { paddingVertical: Spacing.two },
  reportText: { textDecorationLine: 'underline' },
  body: { width: '100%', alignSelf: 'center', padding: Spacing.four, gap: Spacing.four },
  identity: { alignItems: 'center', gap: Spacing.one },
  centered: { textAlign: 'center' },
  facts: { borderTopWidth: 1, paddingTop: Spacing.two, gap: Spacing.two },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  offers: { marginHorizontal: -Spacing.four },
});
