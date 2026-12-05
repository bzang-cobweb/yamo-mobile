import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Accordion } from '@/shared/components/Accordion';
import { BottomSheet } from '@/shared/components/BottomSheet';

import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FieldProps, FieldValue, FormFieldDefinition, RepeaterItem } from '../../types';
import { initialValue } from '../../utils/values';
import { ERROR_COLOR, FieldShell } from '../FieldShell';
import { FormField } from '../FormField';

/**
 * Liste de groupes de sous-champs (décision 2026-11-19-contrat-offer-informations) :
 * l'utilisateur ajoute un groupe, le remplit, en retire un. Laravel décrit les
 * sous-champs, le nombre maximal et le libellé du bouton d'ajout ; chaque sous-champ
 * est rendu par le champ générique. Un sous-champ `hidden` (l'identifiant d'un groupe
 * enregistré) n'est pas affiché mais repart tel quel. Les erreurs de l'API d'un
 * sous-champ (`informations.0.title`) s'affichent sous lui.
 *
 * Chaque groupe est une section repliable titrée par son premier texte (décision
 * 2026-11-19-repeater-accordeon) : fermée par défaut ; un groupe qu'on vient
 * d'ajouter s'ouvre pour être rempli, et un groupe en erreur s'ouvre aussi.
 */
export function RepeaterField({ field, value, onChange, errors, disabled }: FieldProps<RepeaterItem[]>) {
  const { t } = useI18n();
  const theme = useTheme();
  const settings = field.repeater;
  // Les groupes ouverts, par position ; tous fermés au départ.
  const [opened, setOpened] = useState<number[]>([]);

  if (!settings) {
    return null;
  }

  const subFields = settings.fields;
  const canAdd = value.length < settings.max_items;
  // Le titre d'un groupe : la valeur de son premier sous-champ texte.
  const titleField = subFields.find((sub) => sub.type === 'text');

  function hasErrors(index: number): boolean {
    return Object.keys(errors ?? {}).some((key) => key.startsWith(`${field.name}.${index}.`));
  }

  function toggle(index: number, open: boolean) {
    setOpened((current) => (open ? [...current, index] : current.filter((at) => at !== index)));
  }

  function add() {
    // Un groupe vide : chaque sous-champ à sa valeur de départ (texte vide).
    const empty = Object.fromEntries(subFields.map((sub) => [sub.name, String(initialValue({ ...sub, default: null }))]));
    // Le nouveau groupe s'ouvre pour être rempli.
    setOpened((current) => [...current, value.length]);
    onChange([...value, empty]);
  }

  function update(index: number, name: string, next: FieldValue) {
    onChange(value.map((item, at) => (at === index ? { ...item, [name]: typeof next === 'string' ? next : String(next) } : item)));
  }

  function remove(index: number) {
    // Les positions suivantes reculent d'une place.
    setOpened((current) => current.filter((at) => at !== index).map((at) => (at > index ? at - 1 : at)));
    onChange(value.filter((_, at) => at !== index));
  }

  // Chaque groupe dans un panneau, quand le serveur le demande (décision 2026-12-05-repeater-en-panneau).
  if (settings.panel) {
    return <RepeaterInPanel field={field} value={value} onChange={onChange} errors={errors} disabled={disabled} />;
  }

  return (
    // L'erreur du champ lui-même (trop de groupes) ; celles des sous-champs vont sous eux.
    <FieldShell field={field} error={errors?.[field.name]?.[0]}>
      <View style={styles.items} testID={`field-${field.name}`}>
        {value.map((item, index) => (
          <Accordion
            key={item.id || `new-${index}`}
            title={(titleField && item[titleField.name]?.trim()) || t('form.repeaterUntitled')}
            open={opened.includes(index) || hasErrors(index)}
            onToggle={(open) => toggle(index, open)}
            style={[styles.item, { borderColor: theme.backgroundSelected }]}
            // Supprimer : une icône sur le titre (décision 2026-11-19-repeater-icone-supprimer).
            action={
              <Pressable
                testID={`field-${field.name}-remove-${index}`}
                accessibilityRole="button"
                accessibilityLabel={t('form.repeaterRemove')}
                disabled={disabled}
                hitSlop={Spacing.two}
                onPress={() => remove(index)}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
                <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={16} tintColor={ERROR_COLOR} />
              </Pressable>
            }
            testID={`field-${field.name}-item-${index}`}>
            {subFields
              .filter((sub) => sub.type !== 'hidden')
              .map((sub) => {
                const path = `${field.name}.${index}.${sub.name}`;

                return (
                  <FormField
                    key={sub.name}
                    field={{ ...sub, name: path }}
                    value={item[sub.name] ?? ''}
                    onChange={(next) => update(index, sub.name, next)}
                    error={errors?.[path]?.[0]}
                    disabled={disabled}
                  />
                );
              })}
          </Accordion>
        ))}
        {canAdd && (
          <Pressable
            testID={`field-${field.name}-add`}
            accessibilityRole="button"
            disabled={disabled}
            onPress={add}
            style={({ pressed }) => [styles.add, { borderColor: theme.primary }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              {`+ ${settings.add_label ?? t('form.repeaterAdd')}`}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </FieldShell>
  );
}

/**
 * La liste en panneau (décision 2026-12-05-repeater-en-panneau) : une ligne par groupe, son titre (son premier texte),
 * bordée de rouge s'il a une erreur de l'API ; ajouter ou toucher une ligne ouvre ses sous-champs, servis, dans un
 * panneau à la hauteur de son contenu, sur un brouillon ; « Valider » (libellé servi) le remet dans le formulaire, « Supprimer »
 * (libellé servi), en rouge, l'en retire. Le formulaire s'enregistre avec tous ses groupes, comme avant.
 */
function RepeaterInPanel({ field, value, onChange, errors, disabled }: FieldProps<RepeaterItem[]>) {
  const { t } = useI18n();
  const theme = useTheme();
  const settings = field.repeater;
  // Le groupe ouvert : sa position (`null` : un nouveau), et son brouillon ; `undefined` : panneau fermé.
  const [editing, setEditing] = useState<{ index: number | null; draft: RepeaterItem } | undefined>(undefined);

  if (!settings?.panel) {
    return null;
  }
  const panel = settings.panel;
  const subFields = settings.fields;
  const titleField = subFields.find((sub) => sub.type === 'text');
  const titleOf = (item: RepeaterItem) => (titleField && item[titleField.name]?.trim()) || t('form.repeaterUntitled');
  const hasErrors = (index: number) => Object.keys(errors ?? {}).some((key) => key.startsWith(`${field.name}.${index}.`));
  // Un sous-champ obligatoire vide : pas encore de « Valider ».
  const complete = (item: RepeaterItem) => subFields.every((sub: FormFieldDefinition) => !sub.required || sub.type === 'hidden' || (item[sub.name] ?? '').trim() !== '');

  function open(index: number | null) {
    const draft = index === null
      ? Object.fromEntries(subFields.map((sub) => [sub.name, String(initialValue({ ...sub, default: null }))]))
      : { ...value[index] };
    setEditing({ index, draft });
  }

  function submit() {
    if (!editing) {
      return;
    }
    onChange(editing.index === null ? [...value, editing.draft] : value.map((item, at) => (at === editing.index ? editing.draft : item)));
    setEditing(undefined);
  }

  function remove() {
    if (editing?.index !== null && editing?.index !== undefined) {
      const index = editing.index;
      onChange(value.filter((_, at) => at !== index));
    }
    setEditing(undefined);
  }

  return (
    <FieldShell field={field} error={errors?.[field.name]?.[0]}>
      <View style={styles.items} testID={`field-${field.name}`}>
        {value.map((item, index) => (
          <Pressable
            key={item.id || `new-${index}`}
            testID={`field-${field.name}-item-${index}`}
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => open(index)}
            style={({ pressed }) => [styles.line, { borderColor: hasErrors(index) ? ERROR_COLOR : theme.backgroundSelected }, pressed && styles.pressed]}>
            <ThemedText style={styles.lineTitle} numberOfLines={1}>
              {titleOf(item)}
            </ThemedText>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} tintColor={theme.textSecondary} />
          </Pressable>
        ))}
        {value.length < settings.max_items && (
          <Pressable
            testID={`field-${field.name}-add`}
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => open(null)}
            style={({ pressed }) => [styles.add, { borderColor: theme.primary }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              {`+ ${settings.add_label ?? t('form.repeaterAdd')}`}
            </ThemedText>
          </Pressable>
        )}
      </View>
      <BottomSheet
        visible={editing !== undefined}
        title={editing ? (editing.index === null ? settings.add_label ?? t('form.repeaterAdd') : titleOf(value[editing.index] ?? editing.draft)) : ''}
        onClose={() => setEditing(undefined)}
        fitContent
        testID={`field-${field.name}-panel`}>
        {editing && (
          <ScrollView contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled" testID={`field-${field.name}-panel-body`}>
            {subFields
              .filter((sub) => sub.type !== 'hidden')
              .map((sub) => {
                const path = editing.index === null ? sub.name : `${field.name}.${editing.index}.${sub.name}`;

                return (
                  <FormField
                    key={sub.name}
                    field={{ ...sub, name: path }}
                    value={editing.draft[sub.name] ?? ''}
                    onChange={(next: FieldValue) => setEditing({ ...editing, draft: { ...editing.draft, [sub.name]: typeof next === 'string' ? next : String(next) } })}
                    error={editing.index === null ? undefined : errors?.[path]?.[0]}
                  />
                );
              })}
            <Pressable
              testID={`field-${field.name}-panel-submit`}
              accessibilityRole="button"
              disabled={!complete(editing.draft)}
              onPress={submit}
              style={({ pressed }) => [styles.submit, { backgroundColor: theme.primary }, !complete(editing.draft) && styles.disabled, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                {panel.submit}
              </ThemedText>
            </Pressable>
            {editing.index !== null && (
              <Pressable testID={`field-${field.name}-panel-remove`} accessibilityRole="button" onPress={remove} style={({ pressed }) => [styles.panelRemove, pressed && styles.pressed]}>
                <ThemedText style={{ color: ERROR_COLOR }}>{panel.remove}</ThemedText>
              </Pressable>
            )}
          </ScrollView>
        )}
      </BottomSheet>
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 8, paddingHorizontal: Spacing.three, paddingVertical: Spacing.three },
  lineTitle: { flex: 1 },
  panel: { gap: Spacing.three, padding: Spacing.four },
  submit: { alignItems: 'center', paddingVertical: Spacing.three, borderRadius: 12 },
  disabled: { opacity: 0.5 },
  panelRemove: { alignItems: 'center', paddingVertical: Spacing.two },
  items: { gap: Spacing.three },
  item: { marginTop: 0, borderWidth: 1, borderRadius: 8, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  remove: { paddingHorizontal: Spacing.two },
  add: { alignItems: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: 8, paddingVertical: Spacing.three },
  pressed: { opacity: 0.6 },
});
