import { router } from 'expo-router';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Alert, ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ApiError, NetworkError } from '@/shared/api/errors';
import { useFixedFooter, type RevealTarget } from '@/shared/components/FixedFooterLayout';
import { useI18n } from '@/shared/i18n/I18nContext';
import { useBackStep, useFormStep } from '@/shared/navigation/BackStack';
import { TONE_COLORS } from '@/shared/components/StatusTag';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { openServed } from '@/shared/navigation/served';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { formService } from '../services/FormService';
import type { FieldValue, FormDefinition, FormErrors, FormFieldDefinition, FormStepSummary as StepSummary, FormTarget, FormValues } from '../types';
import { conditionMet, countryKey, dependentOptions, fieldError, hasPendingUploads, initialValues, isStepVisible, isVisible, submittedValues } from '../utils/values';
import { ERROR_COLOR } from './FieldShell';
import { FooterAction } from './FooterAction';
import { FormActions } from './FormActions';
import { FormAvatarHeader } from './FormAvatarHeader';
import { FormField } from './FormField';
import { FormReview } from './FormReview';
import { FormStepSummary } from './FormStepSummary';
import { CODE_LENGTH } from './fields/CodeField';

type DynamicFormProps = {
  definition: FormDefinition;
  /** Envoie les valeurs ; une `ApiError` 422 est affichée sous les champs concernés. */
  onSubmit: (values: FormValues) => Promise<void>;
  /** Le titre est affiché par l'en-tête de l'écran : le formulaire ne le répète pas. */
  hideTitle?: boolean;
  /** Un champ qui recharge le formulaire (`reloads`) a changé : le redemander avec sa valeur. */
  onReload?: (field: string, value: string) => void;
  /** L'enregistrement auquel le formulaire est lié : envoyé avec la validation d'une étape. */
  record?: string;
  /**
   * Des valeurs de départ choisies par l'app, à la place des valeurs par défaut servies (le canal présélectionné,
   * l'indicatif mémorisé : décision 2026-11-28-app-connexion-panneau). Seuls les champs du formulaire sont repris.
   */
  defaults?: FormValues;
  /**
   * Une action sous le formulaire (`after_submit`) ouvre un formulaire (décision 2026-11-28-actions-sous-formulaire),
   * avec ce qui est saisi à cet instant (le panneau de connexion le reporte d'une page à l'autre, décision
   * 2026-11-30-connexion-et-inscription-separees) ; absent : sa page du profil (`/forms/[form]`), avec ses paramètres.
   */
  onOpenForm?: (target: FormTarget, values: FormValues) => void;
  /** Recharger ce formulaire (suite `reload` d'une action) ; absent : le message seul. */
  onReloadForm?: () => void;
};

/** Par défaut, un formulaire ouvert par une action : sa page du profil, avec ses paramètres en texte. */
export function openFormPage({ name, params }: FormTarget) {
  router.push({ pathname: '/forms/[form]', params: { ...formParams(params), form: name } });
}

/** Les paramètres d'un formulaire ouvert, en texte (la query string de `GET forms/{name}`). */
export function formParams(params: FormTarget['params']): Record<string, string> {
  return Object.fromEntries(Object.entries(params ?? {}).map(([key, value]) => [key, String(value)]));
}

/**
 * Affiche un formulaire décrit par l'API : un composant par champ, valeurs
 * saisies, bouton d'envoi. Il ne valide rien lui-même : les erreurs viennent
 * de l'API, qui applique les règles déclarées avec le formulaire.
 *
 * Formulaire à étapes (`steps`) : une étape à la fois, « Étape 2 sur 3 ». « Suivant »
 * fait valider l'étape par l'API avant d'afficher la suivante ; à la dernière étape,
 * le bouton d'envoi envoie tout. Le retour à l'étape précédente, sans rien perdre, est
 * la flèche de l'en-tête de l'écran ; sans en-tête, un lien « Précédent ».
 *
 * Une action irréversible (`submit.destructive`, supprimer son compte…) a un
 * bouton d'envoi rouge.
 *
 * Dans un écran à barre fixe (`FixedFooterLayout`), le bouton d'envoi y est placé,
 * en bas de l'écran (décision 2026-11-19-contrat-bouton-fixe-formulaires) ; un envoi
 * refusé fait défiler jusqu'au premier champ en erreur. Sinon, il reste sous les champs.
 *
 * Pour repartir des valeurs par défaut (autre formulaire, autre langue), le
 * monter avec une `key` différente.
 */
export function DynamicForm({ definition, onSubmit, hideTitle = false, onReload, record, defaults, onOpenForm = openFormPage, onReloadForm }: DynamicFormProps) {
  const destructive = definition.submit.destructive === true;
  // Un formulaire sans bouton (le code, envoyé dès le sixième chiffre) : ni barre fixe ni bouton sous les champs.
  const submitHidden = definition.submit.hidden === true;
  // L'alignement des titres vient de la définition du formulaire (décision 2026-11-19-alignement-titre-formulaire).
  const titleAlign = { textAlign: definition.title_align === 'center' ? 'center' : 'left' } as const;
  const { t } = useI18n();
  const [values, setValues] = useState<FormValues>(() => {
    const served = initialValues(definition);
    // Une valeur de l'app ne s'applique qu'à un champ du formulaire : rien d'autre n'est envoyé.
    const chosen = Object.entries(defaults ?? {}).filter(([name, value]) => name in served && value !== '' && value !== null && value !== undefined);

    return { ...served, ...Object.fromEntries(chosen) };
  });
  // Un code complet envoie le formulaire, sans toucher le bouton (décision 2026-11-28-app-connexion-panneau) : compteur
  // des envois demandés, lu après le rendu qui porte la valeur saisie.
  const [autoSubmit, setAutoSubmit] = useState(0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Un envoi en cours, su tout de suite : un second toucher avant le nouveau rendu n'envoie pas
  // le formulaire deux fois (décision 2026-11-23-pas-de-double-envoi).
  const inFlight = useRef(false);
  const uploading = hasPendingUploads(values);
  // Les étapes dont les conditions sont remplies ; une étape cachée est sautée, l'API valide toujours l'étape par son
  // rang dans toutes les étapes (décision 2026-12-06-vente-arbitrages-audit).
  const allSteps = definition.steps ?? [];
  const steps = allSteps.filter((candidate) => isStepVisible(candidate, values));
  const [step, setStep] = useState(0);
  // Ce que l'API a rendu, par étape qui le montre ; refait chaque fois qu'on y avance (contrat web 2026-12-28-total-avant-envoi).
  const [summaries, setSummaries] = useState<Record<number, StepSummary | null>>({});
  const summary = summaries[step] ?? null;
  const isLastStep = steps.length === 0 || step === steps.length - 1;
  // Une étape intermédiaire garde « Suivant » : seul l'envoi final peut être caché.
  const currentStep = steps[step];
  // Une étape peut attendre qu'un champ soit rempli pour montrer son bouton (`submit_when_filled`, « afficher le bouton
  // prendre ce pack seulement si un pack est sélectionné », décision web 2026-12-16-les-packs-en-panneau).
  const awaited = currentStep?.submit_when_filled ? values[currentStep.submit_when_filled] : undefined;
  const awaitedEmpty = Boolean(currentStep?.submit_when_filled) && (awaited === undefined || awaited === null || awaited === '' || (Array.isArray(awaited) && awaited.length === 0));
  const showSubmit = !(submitHidden && isLastStep) && !awaitedEmpty;
  // Les champs de l'étape, dans l'ordre où l'étape les cite.
  const visibleFields = (
    currentStep
      ? currentStep.fields.flatMap((name) => definition.fields.filter((field) => field.name === name))
      : definition.fields
  ).filter((field) => isVisible(field, values));

  function previousStep() {
    setErrors({});
    setMessage(null);
    setStep((current) => Math.max(0, current - 1));
  }

  // Avec un en-tête de retour, sa flèche revient à l'étape précédente (à partir de l'étape 2).
  const hasBackHeader = useBackStep(step > 0, previousStep);
  // L'étape, pour la croix de l'en-tête à partir de la 2e (décision 2026-11-25-croix-formulaire-etapes).
  useFormStep(steps.length > 0 ? step : null);

  /** Noms envoyés pour des champs (un téléphone envoie aussi son pays). */
  function namesOf(fields: FormFieldDefinition[]): string[] {
    return fields.flatMap((field) => (field.type === 'phone' ? [field.name, countryKey(field.name)] : [field.name]));
  }

  function change(name: string, value: FieldValue) {
    // Un champ qui recharge le formulaire (la langue de saisie, décision 2026-11-19-contrat-langue-saisie-allemand) :
    // les autres valeurs vont être remplacées ; si elles ont changé, on demande d'abord.
    const reloading = definition.fields.find((field) => field.name === name)?.reloads === true;
    if (reloading && onReload && typeof value === 'string' && value !== values[name]) {
      const initial = initialValues(definition);
      const edited = Object.keys(values).some((key) => key !== name && JSON.stringify(values[key]) !== JSON.stringify(initial[key]));
      if (edited) {
        Alert.alert(t('form.reloadConfirm'), undefined, [
          { text: t('list.cancel'), style: 'cancel' },
          { text: t('form.reloadContinue'), style: 'destructive', onPress: () => onReload(name, value) },
        ]);
      } else {
        onReload(name, value);
      }

      return;
    }

    // Liste dépendante : changer le parent vide ses enfants (ex. le pays vide la région).
    const children = definition.fields.filter((field) => field.depends_on === name).map((field) => field.name);

    setValues((current) => ({ ...current, [name]: value, ...Object.fromEntries(children.map((child) => [child, ''])) }));
    setErrors(({ [name]: _cleared, ...rest }) => rest);

    const changed = definition.fields.find((field) => field.name === name);
    if (changed?.type === 'code' && isLastStep && typeof value === 'string' && value.length === CODE_LENGTH && value !== values[name]) {
      setAutoSubmit((count) => count + 1);
    }
  }

  /**
   * Le champ tel qu'affiché : options filtrées par le parent ; unité qui suit la
   * valeur d'un autre champ (« FCFA / jour » si « Meublé » est coché).
   */
  function shown(field: FormFieldDefinition): FormFieldDefinition {
    // Obligatoire sous condition : marqué obligatoire dès qu'elle est remplie (décision 2026-12-06-terrain-surface-titre-obligatoires).
    let current = field.required_when && conditionMet(field.required_when, values) ? { ...field, required: true } : field;

    if (field.suffix_when) {
      const other = values[field.suffix_when.field];
      current = { ...current, suffix: field.suffix_when.suffixes[String(other ?? '')] ?? field.suffix };
    }

    if (!field.depends_on) {
      return current;
    }

    return { ...current, options: dependentOptions(field, values) };
  }

  function isDisabled(field: FormFieldDefinition): boolean {
    // Un téléphone verrouillé ne verrouille que son pays : le numéro reste à saisir.
    const locked = Boolean(field.locked) && field.type !== 'phone';

    return submitting || Boolean(field.readonly) || locked || (Boolean(field.depends_on) && !values[field.depends_on ?? '']);
  }

  /** Erreur d'un champ ; celle du pays d'un téléphone s'affiche sous le téléphone. */
  function errorOf(field: FormFieldDefinition): string | undefined {
    return fieldError(errors, field.name) ?? (field.type === 'phone' ? fieldError(errors, countryKey(field.name)) : undefined);
  }

  // La mise en page à barre fixe de l'écran, s'il en a une : le bouton d'envoi va dans la barre, sauf si la définition
  // le veut sous les champs (`submit.inline`, décision 2026-11-28-bouton-dans-le-contenu) ; le défilement vers une
  // étape ou une erreur passe toujours par elle.
  const layout = useFixedFooter();
  // Une étape peut aussi le vouloir dans le contenu (`inline_submit`, « mettre le bouton prendre un nouveau pack dans la
  // zone de contenu », décision web 2026-12-16-prendre-un-pack-depuis-une-offre) ; les autres gardent la barre.
  const footer = definition.submit.inline === true || currentStep?.inline_submit === true ? null : layout;
  const footerId = useId();
  const root = useRef<RevealTarget>(null);
  const fieldViews = useRef<Record<string, RevealTarget | null>>({});
  // La dernière version de `submit` (elle lit l'état courant), pour le bouton de la barre.
  const submitRef = useRef<() => Promise<void>>(async () => undefined);
  const messageView = useRef<RevealTarget>(null);
  const [revealError, setRevealError] = useState(0);
  const busy = submitting || uploading;
  // Une étape peut servir le libellé de son bouton (« Prendre ce pack ») ; sinon « Suivant ».
  const buttonLabel = submitting ? t('form.submitting') : isLastStep ? definition.submit.label : (currentStep?.next_label ?? t('form.next'));

  useEffect(() => {
    submitRef.current = submit;
  });

  // Le code complet : l'envoi part avec la valeur saisie (`submitRef` vient d'être mis à jour, dans ce même rendu).
  useEffect(() => {
    if (autoSubmit > 0) {
      void submitRef.current();
    }
  }, [autoSubmit]);

  // Avant que l'écran soit peint : la barre apparaît avec le formulaire, sans délai.
  useLayoutEffect(() => {
    if (footer === null) {
      return;
    }
    if (!showSubmit) {
      footer.set(footerId, null);

      return;
    }
    footer.set(
      footerId,
      <SubmitButton label={buttonLabel} busy={busy} submitting={submitting} destructive={destructive} onPress={() => void submitRef.current()} />,
    );
  }, [footer, footerId, buttonLabel, busy, submitting, destructive, showSubmit]);

  // En partant (formulaire fermé), il rend la barre.
  useLayoutEffect(() => () => footer?.set(footerId, null), [footer, footerId]);

  // Une autre étape (suivante ou précédente) s'affiche depuis son début ; pas au premier affichage.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current !== step) {
      shownStep.current = step;
      layout?.reveal(root.current);
    }
  }, [layout, step]);

  // Un envoi refusé : jusqu'au premier champ en erreur, dans l'ordre d'affichage ; sans champ, jusqu'au message, écrit sous
  // les champs et donc derrière la barre du bouton dans un formulaire long (décision web 2027-01-01-message-d-erreur-visible).
  useEffect(() => {
    if (revealError === 0 || layout === null) {
      return;
    }
    const first = visibleFields.find((field) => field.type !== 'hidden' && errorOf(field) !== undefined);
    layout.reveal(first ? (fieldViews.current[first.name] ?? null) : messageView.current);
    // Seulement après un envoi refusé, pas à chaque frappe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealError]);

  async function submit() {
    if (uploading || inFlight.current) {
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    setErrors({});
    setMessage(null);

    try {
      const all = submittedValues(definition, values);

      if (isLastStep) {
        await onSubmit(all);
      } else {
        // Étape intermédiaire : l'API valide ses seuls champs, puis l'étape suivante s'affiche.
        const names = new Set(namesOf(visibleFields));
        const read = await formService.validateStep(definition.name, allSteps.indexOf(currentStep) + 1, Object.fromEntries(Object.entries(all).filter(([name]) => names.has(name))), record);
        setSummaries((current) => ({ ...current, [step + 1]: read }));
        setStep(step + 1);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        // Un champ caché n'affiche pas son erreur : elle se lit en message.
        const fieldNames = namesOf(visibleFields.filter((field) => field.type !== 'hidden'));
        setErrors(error.errors);
        // Erreur qui ne vise aucun champ affiché (trop d'essais, champ ajouté par l'app…) : message général.
        const onFields = Object.keys(error.errors).some((key) => fieldNames.includes(key.split('.')[0]));
        setMessage(onFields ? null : (Object.values(error.errors)[0]?.[0] ?? error.message));
      } else if (error instanceof NetworkError) {
        setMessage(t('offline.message'));
      } else {
        setMessage(t('error.unknown'));
      }
      setRevealError((count) => count + 1);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  // Le sous-titre et la description à la première étape seulement, si le serveur le veut (`intro_first_step`, décision
  // web 2026-12-16-prendre-un-pack-depuis-une-offre) : « 2 packs disponibles » ne se répète pas au-dessus des formules.
  const introHidden = definition.intro_first_step === true && step > 0;
  const subtitle = introHidden ? null : definition.subtitle;
  const description = introHidden ? null : definition.description;

  return (
    <View ref={root} collapsable={false} style={styles.form} testID={`form-${definition.name}`}>
      {/* Une personne en tête : sa photo ou ses initiales, bordée de vert en ligne, et son nom (décision
          2026-12-05-membre-formulaire-servi). */}
      {definition.avatar && <FormAvatarHeader avatar={definition.avatar} />}
      {/* Un titre de navigation, dans la barre du haut : le titre en gras en tête du contenu, le sous-titre en gris dessous
          (décision 2026-11-22-formulaire-titre-navigation). Sinon, avec le titre dans la barre du haut, le sous-titre prend
          le style de titre mesuré, 18 en gras (décisions 2026-11-22-formulaire-sous-titre-style-titre et
          2026-11-22-formulaire-titre-plus-petit) ; sans barre, le grand titre et le sous-titre en gris. */}
      {/* Servi vide (`''`), une barre sans titre : le titre reste en tête du contenu (« enlever le titre du panel »). */}
      {hideTitle && typeof definition.navigation_title === 'string' ? (
        (definition.title !== null || subtitle !== null) && (
          <View style={styles.header}>
            {definition.title !== null && (
              <ThemedText accessibilityRole="header" style={[styles.contentTitle, titleAlign]} testID="form-title">
                {definition.title}
              </ThemedText>
            )}
            {subtitle !== null && (
              <ThemedText themeColor="textSecondary" style={titleAlign} testID="form-subtitle">
                {subtitle}
              </ThemedText>
            )}
          </View>
        )
      ) : (
        ((!hideTitle && definition.title !== null) || subtitle !== null) && (
          <View style={styles.header}>
            {!hideTitle && definition.title !== null && (
              <ThemedText type="subtitle" accessibilityRole="header" style={titleAlign} testID="form-title">
                {definition.title}
              </ThemedText>
            )}
            {subtitle !== null &&
              (hideTitle ? (
                <ThemedText accessibilityRole="header" style={[styles.contentTitle, titleAlign]} testID="form-subtitle">
                  {subtitle}
                </ThemedText>
              ) : (
                <ThemedText themeColor="textSecondary" style={titleAlign} testID="form-subtitle">
                  {subtitle}
                </ThemedText>
              ))}
          </View>
        )
      )}

      {/* Une note à part, sous le titre : un avertissement, en orange (décision 2026-11-22-formulaire-note), à la taille du
          texte (décision web 2026-12-26-note-a-la-taille-du-texte), avant la description (décision 2026-12-04-note-avant-description). */}
      {definition.notice ? (
        <ThemedText style={[{ color: TONE_COLORS.warning }, titleAlign]} testID="form-notice">
          {definition.notice}
        </ThemedText>
      ) : null}
      {/* Une description sous la note, en gris : le titre du logement (décision 2026-11-22-formulaire-description). */}
      {description ? (
        <ThemedText themeColor="textSecondary" style={titleAlign} testID="form-description">
          {description}
        </ThemedText>
      ) : null}
      {/* Un avis à lire, comme une carte (décision web 2026-12-10-avis-lecture-carte). */}
      {definition.review ? <FormReview review={definition.review} /> : null}

      {currentStep && (
        <View style={styles.header}>
          {/* « Étape 2 sur 3 », sauf si le serveur n'en veut pas (`step_progress: false`). */}
          {definition.step_progress !== false && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.progress} testID="form-step-progress">
              {t('form.stepOf', { current: step + 1, total: steps.length })}
            </ThemedText>
          )}
          {currentStep.title !== null && (
            <ThemedText type="subtitle" accessibilityRole="header" style={titleAlign} testID="form-step-title">
              {currentStep.title}
            </ThemedText>
          )}
          {currentStep.subtitle && (
            <ThemedText themeColor="textSecondary" style={titleAlign} testID="form-step-subtitle">
              {currentStep.subtitle}
            </ThemedText>
          )}
        </View>
      )}

      {summary && <FormStepSummary summary={summary} />}

      {visibleFields.map((field) => (
        <View
          key={field.name}
          collapsable={false}
          ref={(view) => {
            fieldViews.current[field.name] = view;
          }}>
          <FormField
            field={shown(field)}
            value={values[field.name]}
            onChange={(value) => change(field.name, value)}
            error={errorOf(field)}
            errors={errors}
            disabled={isDisabled(field)}
            onSubmitEditing={submit}
            country={field.type === 'phone' ? String(values[countryKey(field.name)] ?? '') : undefined}
            onCountryChange={field.type === 'phone' ? (country) => change(countryKey(field.name), country) : undefined}
            countryLocked={field.type === 'phone' && Boolean(field.locked)}
            onFill={(filled) => Object.entries(filled).forEach(([name, filledValue]) => change(name, filledValue))}
            afterValue={field.calendar?.after ? String(values[field.calendar.after] ?? '') : undefined}
          />
        </View>
      ))}

      {message && (
        <View ref={messageView} collapsable={false}>
          <ThemedText type="small" style={styles.message} accessibilityRole="alert" testID="form-message">
            {message}
          </ThemedText>
        </View>
      )}

      {/* Sans barre fixe : le bouton sous les champs (aucun si l'envoi est caché). */}
      {footer === null && showSubmit && <SubmitButton label={buttonLabel} busy={busy} submitting={submitting} destructive={destructive} onPress={() => void submit()} />}

      {/* Rien à envoyer, mais un bouton servi : « Ouvrir la discussion » (décision web 2027-01-01-mon-signalement-en-panneau). */}
      {definition.footer_action ? <FooterAction action={definition.footer_action} testID="form-footer-action" /> : null}

      {/* Les liens servis sous le formulaire, chacun vers un autre formulaire : « Vérifier mon adresse » sous le
          changement d'e-mail (décision 2026-11-27-formulaire-liens). */}
      {(definition.links ?? []).map((link) => (
        <Pressable
          key={link.form}
          testID={`form-link-${link.form}`}
          accessibilityRole="link"
          disabled={submitting}
          // Là où le serveur le dit ; sans indication, une page (décision web 2026-12-19-sans-indication-une-page).
          onPress={() => openServed({ form: link.form, opens_in: link.opens_in ?? null })}>
          <ThemedText type="linkPrimary">{link.label}</ThemedText>
        </Pressable>
      ))}

      {/* Les actions servies sous le formulaire, après le bouton et les liens : « Envoyer un nouveau code »,
          « Mot de passe oublié ? » (décision 2026-11-28-actions-sous-formulaire). */}
      {(definition.after_submit ?? []).length > 0 && (
        <FormActions
          actions={definition.after_submit ?? []}
          onOpenForm={(target) => onOpenForm(target, values)}
          onReload={onReloadForm}
          disabled={submitting}
          align={definition.title_align === 'center' ? 'center' : 'start'}
        />
      )}

      {step > 0 && !hasBackHeader && (
        <Pressable testID="form-previous" accessibilityRole="button" disabled={submitting} onPress={previousStep}>
          <ThemedText type="linkPrimary">← {t('form.previous')}</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Le titre en tête du contenu, sous la barre : 18 en gras (décision 2026-11-22-formulaire-titre-plus-petit).
  contentTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  form: { gap: Spacing.three },
  header: { gap: Spacing.one },
  progress: { textAlign: 'center' },
  message: { color: ERROR_COLOR },
  button: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: 8,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  // Un libellé long passe sur deux lignes, au milieu, sans toucher les bords.
  buttonLabel: { textAlign: 'center', flexShrink: 1 },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
});

/**
 * Le bouton d'envoi : « Suivant » ou le libellé d'envoi ; rouge pour une action
 * irréversible ; désactivé pendant un envoi (un fichier en cours d'envoi : l'étape
 * et l'enregistrement attendent, décision 2026-11-19-contrat-champ-upload-photos).
 */
export function SubmitButton({
  label,
  busy,
  submitting,
  destructive,
  onPress,
  testID = 'form-submit',
  small = false,
}: {
  label: string;
  busy: boolean;
  submitting: boolean;
  destructive: boolean;
  onPress: () => void;
  testID?: string;
  /** À côté d'un second bouton : son libellé à la même taille que le sien, pour tenir dans la moitié de la largeur. */
  small?: boolean;
}) {
  const theme = useTheme();
  // Le premier appui après une frappe se perdait (il fallait toucher deux fois) : sur iOS, `TextInput` prend la main à
  // chaque changement de sélection quand React Native croit un toucher en cours, et la garde jusqu'au toucher suivant,
  // qui lui revient au lieu d'atteindre ce bouton. Le bouton reçoit pourtant le toucher brut : s'il n'a pas eu l'appui,
  // un toucher bref sur lui envoie quand même (un seul envoi : l'appui normal, s'il a lieu, l'emporte).
  const pressedIn = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => {
        pressedIn.current = true;
      }}
      onTouchStart={(event) => {
        touchStart.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        const handled = pressedIn.current;
        touchStart.current = null;
        pressedIn.current = false;
        if (handled || busy || start === null) {
          return;
        }
        // Un toucher, pas un glissé.
        if (Math.abs(event.nativeEvent.pageX - start.x) < 10 && Math.abs(event.nativeEvent.pageY - start.y) < 10) {
          onPress();
        }
      }}
      disabled={busy}
      accessibilityState={{ disabled: busy }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: destructive ? ERROR_COLOR : theme.primary },
        busy && styles.disabled,
        pressed && styles.pressed,
      ]}>
      {submitting && <ActivityIndicator color={theme.onPrimary} />}
      <ThemedText type={small ? 'smallBold' : 'default'} style={[styles.buttonLabel, { color: theme.onPrimary }]}>{label}</ThemedText>
    </Pressable>
  );
}
