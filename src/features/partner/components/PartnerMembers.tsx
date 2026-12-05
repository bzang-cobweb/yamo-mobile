import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/features/auth/components/Avatar';
import { FormSheet } from '@/features/form/components/FormSheet';
import { List } from '@/shared/components/List';
import { StatusTag, TONE_COLORS } from '@/shared/components/StatusTag';
import { showToast } from '@/shared/components/Toast';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { PartnerLoader } from './PartnerLoader';
import type { PartnerMember } from '../types';

const AVATAR_SIZE = 40;
/** La bordure de la photo d'un membre, et son vert « en ligne » (celui des pastilles « succès »). */
const PHOTO_BORDER = 2;
const ONLINE_COLOR = TONE_COLORS.success;

/**
 * Les membres d'un partenaire, lus avec lui (décisions 2026-11-27-partenaire-membres,
 * 2026-11-27-partenaire-membre-panneau et 2026-11-27-membres-recherche) : la recherche (nom, e-mail, téléphone), le
 * nombre de ses comptes (« 3 membres »), puis chacun, sa photo, son nom et
 * la pastille verte « Administrateur » (la photo bordée de vert s'il est en ligne), les administrateurs d'abord (l'ordre servi). Toucher un membre ouvre son
 * panneau, à la hauteur de son contenu : sa photo, son nom, son téléphone et son e-mail. Le panneau « Membres » d'une
 * notification de partenaire.
 */
export function PartnerMembers({ id }: { id: string }) {
  const { t } = useI18n();
  // Le membre ouvert, par son identifiant : relu, son panneau suit un changement (« Administrateur »).
  const [openId, setOpenId] = useState<string | null>(null);
  // La recherche, dans l'app : tous ses comptes sont déjà là (décision 2026-11-27-membres-recherche).
  const [search, setSearch] = useState('');

  return (
    <PartnerLoader id={id}>
      {(partner) => (
        <>
          <List
            items={matching(partner.members ?? [], search)}
            keyExtractor={(member) => member.id}
            renderItem={(member) => <MemberRow member={member} onPress={() => setOpenId(member.id)} />}
            search={{ value: search, onChange: setSearch, placeholder: t('partners.members_search') }}
            header={
              partner.members_label ? (
                <ThemedText type="smallBold" testID="partner-members-count">
                  {partner.members_label}
                </ThemedText>
              ) : null
            }
            empty={search.trim() !== '' ? t('partners.members_none') : null}
            contentContainerStyle={styles.body}
            testID="partner-members"
          />
          {/* Dans la fenêtre du panneau « Membres » : il s'ouvre par-dessus. */}
          <MemberSheet partnerId={partner.id} memberId={openId} onClose={() => setOpenId(null)} />
        </>
      )}
    </PartnerLoader>
  );
}

/** Sans accents ni majuscules : « Zoé » se trouve en tapant « zoe ». */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Les membres dont le nom, l'e-mail ou le téléphone contient la saisie ; tous sans saisie. */
function matching(members: PartnerMember[], search: string): PartnerMember[] {
  const term = fold(search.trim());
  if (term === '') {
    return members;
  }

  return members.filter((member) => [member.name, member.email, member.phone].some((value) => value !== null && fold(value).includes(term)));
}

function MemberRow({ member, onPress }: { member: PartnerMember; onPress: () => void }) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: theme.backgroundSelected }, pressed && styles.pressed]}
      testID={`partner-member-${member.id}`}>
      <MemberPhoto member={member} size={AVATAR_SIZE} testID={`partner-member-${member.id}-photo`} />
      <ThemedText style={styles.name} numberOfLines={1} testID={`partner-member-${member.id}-name`}>
        {member.name}
      </ThemedText>
      {member.tag && <StatusTag tag={member.tag} testID={`partner-member-${member.id}-tag`} />}
    </Pressable>
  );
}

/**
 * La photo d'un membre (ou ses initiales), bordée : verte s'il est en ligne, discrète sinon (décision
 * 2026-11-27-membres-photo-en-ligne). La liste et son panneau.
 */
function MemberPhoto({ member, size, testID }: { member: PartnerMember; size: number; testID: string }) {
  const theme = useTheme();
  const outer = size + PHOTO_BORDER * 2;

  return (
    <View
      style={[styles.photo, { width: outer, height: outer, borderRadius: outer / 2, borderColor: member.online ? ONLINE_COLOR : theme.backgroundSelected }]}
      testID={testID}>
      <Avatar user={{ initials: member.initials, avatar_url: member.photo }} size={size} />
    </View>
  );
}

/**
 * Le panneau d'un membre, par-dessus la liste : le formulaire servi `partner.member` (décision
 * 2026-12-05-membre-formulaire-servi), à la hauteur de son contenu ; fermé ou après un envoi, le partenaire est relu (la
 * pastille, l'ordre, un membre retiré).
 */
function MemberSheet({ partnerId, memberId, onClose }: { partnerId: string; memberId: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['partner', partnerId] });

  return (
    <FormSheet
      link={memberId === null ? null : memberFormLink(partnerId, memberId)}
      onClose={() => {
        onClose();
        refresh();
      }}
      onDone={(message) => {
        showToast(message);
        onClose();
        refresh();
      }}
      testID="partner-member-sheet"
    />
  );
}

/** Le lien du formulaire d'un membre : `/profile/partner.member?record=12.5`. */
export function memberFormLink(partnerId: string, memberId: string): string {
  return `/profile/partner.member?record=${encodeURIComponent(`${partnerId}.${memberId}`)}`;
}

const styles = StyleSheet.create({
  body: { width: '100%', maxWidth: MaxContentWidth / 2, alignSelf: 'center', padding: Spacing.four },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two, borderBottomWidth: 1 },
  name: { flex: 1 },
  pressed: { opacity: 0.6 },
  photo: { borderWidth: PHOTO_BORDER, alignItems: 'center', justifyContent: 'center' },
});
