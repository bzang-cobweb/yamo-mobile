import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/features/auth/components/Avatar';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { TONE_COLORS } from '@/shared/components/StatusTag';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { NotificationStep } from '../types';

/**
 * Le suivi d'une demande comme une conversation, sur la page d'une notification
 * (décisions 2026-11-20-suivi-demande et 2026-11-20-suivi-conversation) : ses
 * étapes, de la plus ancienne à la plus récente. Celles du lecteur à droite, sans nom (décision
 * 2026-12-09-fil-sans-toi) ; celles de l'autre partie à gauche, avec son nom, sans photo (décision
 * 2026-11-21-conversation-sans-photo). Dessous, le message (à défaut le libellé de l'étape,
 * « Demande acceptée »), puis la date, alignée à droite (l'heure seule le jour même), précédée de
 * « Modifié » pour une étape modifiée (décision 2026-11-21-etape-modifiee-date).
 * Le nom de l'autre ouvre sa page (`onOpen`). Après la date d'une étape
 * du lecteur, des coches (décision 2026-11-20-coches-lecture) : une grise, l'autre ne
 * s'est pas connecté depuis ; deux grises, connecté sans l'avoir lue ; deux vertes, lue.
 *
 * Chaque étape est un enfant direct du défilement qui la contient (sans enveloppe ; son écart vient du conteneur) : en
 * remontant, les messages précédents s'ajoutent au-dessus sans déplacer celui qu'on lit
 * (`maintainVisibleContentPosition`, décision 2026-12-09-conversation-par-pages-et-mes-offres).
 */
export function NotificationConversation({ steps, onOpen }: { steps: NotificationStep[]; onOpen: (link: string, opensIn?: string | null) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const { user } = useAuth();

  if (steps.length === 0) {
    return null;
  }

  return (
    <>
      {steps.map((step, index) => {
        const mine = user !== null && step.actor !== null && step.actor.id === String(user.id);

        return (
          <View key={step.id} style={[styles.step, mine && styles.stepMine]} testID={`notification-history-${index}`}>
            <View style={[styles.bubble, { backgroundColor: theme.backgroundElement }]} testID={`notification-history-${index}-bubble`}>
              {/* Les messages des autres : en tête, sa photo en petit (ou ses initiales), son nom et, dessous, la date ; les
                  siens, à droite, sans rien de cela, ses coches seules (décisions 2026-12-09-fil-sans-toi et
                  2026-12-09-fil-entete-auteur). */}
              {!mine && step.actor && (
                <View style={styles.header} testID={`notification-history-${index}-header`}>
                  <View testID={`notification-history-${index}-avatar`}>
                    <Avatar user={{ initials: step.actor.initials, avatar_url: step.actor.photo }} size={AUTHOR_AVATAR} />
                  </View>
                  <View style={styles.headerText}>
                    <ThemedText
                      type="smallBold"
                      // Sans page (« Administrateur ») : un texte, pas un lien (décision 2026-12-04-acteur-sans-lien).
                      accessibilityRole={step.actor.link ? 'link' : undefined}
                      onPress={step.actor.link ? () => step.actor && onOpen(step.actor.link, step.actor.opens_in) : undefined}
                      // Le lien sur le nom seul (décision 2026-11-22-liens-sur-le-texte).
                      style={styles.actor}
                      testID={`notification-history-${index}-actor`}>
                      {step.actor.name}
                    </ThemedText>
                    {step.stamp && (
                      <ThemedText type="small" themeColor="textSecondary" style={styles.stamp} testID={`notification-history-${index}-date`}>
                        {step.edited ? `${t('notifications.edited')} ${step.stamp}` : step.stamp}
                      </ThemedText>
                    )}
                  </View>
                </View>
              )}
              <ThemedText type="small" testID={`notification-history-${index}-message`}>
                {step.message ?? step.label}
              </ThemedText>
              {/* Sans auteur (une étape automatique) : la date dessous ; les siens : la date (« Modifié » devant s'il l'a été) et
                  les coches (décision web 2026-12-09-fil-date-sur-les-siens). */}
              {!mine && !step.actor && step.stamp && (
                <View style={styles.footer}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.stamp} testID={`notification-history-${index}-date`}>
                    {step.edited ? `${t('notifications.edited')} ${step.stamp}` : step.stamp}
                  </ThemedText>
                </View>
              )}
              {mine && (step.stamp || step.edited || step.delivery) && (
                <View style={styles.footer}>
                  {(step.stamp || step.edited) && (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.stamp} testID={`notification-history-${index}-date`}>
                      {step.edited ? [t('notifications.edited'), step.stamp].filter(Boolean).join(' ') : step.stamp}
                    </ThemedText>
                  )}
                  {step.delivery && <Ticks delivery={step.delivery} color={theme.textSecondary} testID={`notification-history-${index}-delivery`} />}
                </View>
              )}
            </View>
          </View>
        );
      })}
    </>
  );
}

/** Une coche (envoyée), deux (remise), deux vertes (lue). */
function Ticks({ delivery, color, testID }: { delivery: 'sent' | 'delivered' | 'read'; color: string; testID: string }) {
  const { t } = useI18n();
  const tint = delivery === 'read' ? TONE_COLORS.success : color;
  const check = { ios: 'checkmark', android: 'check', web: 'check' } as const;

  return (
    <View style={styles.ticks} accessible accessibilityLabel={t(`notifications.delivery.${delivery}`)} testID={`${testID}-${delivery}`}>
      <SymbolView name={check} size={12} tintColor={tint} weight="bold" />
      {delivery !== 'sent' && <SymbolView name={check} size={12} tintColor={tint} weight="bold" style={styles.second} />}
    </View>
  );
}

/** La photo de l'auteur d'un message, en petit (décision 2026-12-09-fil-entete-auteur). */
const AUTHOR_AVATAR = 28;

const styles = StyleSheet.create({
  actor: { alignSelf: 'flex-start' },
  // En tête d'un message des autres : la photo, puis le nom et la date dessous.
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headerText: { flexShrink: 1 },
  // Plus petite que le nom (11, le minimum lisible sur iOS ; décision web 2026-12-09-fil-entete-auteur).
  stamp: { fontSize: 11, lineHeight: 14 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, maxWidth: '85%', alignSelf: 'flex-start' },
  // Le lecteur à droite.
  stepMine: { alignSelf: 'flex-end' },
  bubble: { flexShrink: 1, gap: Spacing.half, borderRadius: 12, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  // La date à droite, les coches après.
  footer: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: Spacing.one },
  ticks: { flexDirection: 'row' },
  // La seconde coche chevauche la première.
  second: { marginLeft: -6 },
});
