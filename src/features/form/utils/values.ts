import type { FieldOption, FieldValue, FormDefinition, FormFieldDefinition, FormStep, FormValues, VisibilityCondition } from '../types';

/**
 * Un choix Oui / Non obligatoire : un interrupteur, qui envoie « yes » ou « no »
 * (décision 2026-11-23-regles-oui-non-obligatoires).
 */
export function isYesNoSwitch(field: FormFieldDefinition): boolean {
  return field.type === 'select' && field.required && field.options.map((option) => option.value).join(',') === 'yes,no';
}

/** Valeur de départ d'un champ : la valeur par défaut de l'API, sinon le « vide » de son type. */
export function initialValue(field: FormFieldDefinition): FieldValue {
  // L'interrupteur éteint vaut « no » : un champ non renseigné part sur Non.
  if (isYesNoSwitch(field)) {
    return field.default === 'yes' ? 'yes' : 'no';
  }
  switch (field.type) {
    case 'checkbox':
    case 'switch':
      return field.default === true;
    case 'checkbox_group':
    case 'multiselect':
    case 'chips':
    case 'upload':
      return Array.isArray(field.default) ? field.default.map(String) : [];
    case 'repeater':
      // Les groupes enregistrés, chaque valeur en texte.
      return Array.isArray(field.default)
        ? (field.default as unknown[]).map((item) =>
            Object.fromEntries(Object.entries((item ?? {}) as Record<string, unknown>).map(([key, value]) => [key, value == null ? '' : String(value)])),
          )
        : [];
    case 'range':
      // Deux bornes, vides au départ.
      return Array.isArray(field.default) ? [0, 1].map((index) => (field.default as unknown[])[index] == null ? '' : String((field.default as unknown[])[index])) : ['', ''];
    case 'hidden':
      // Un drapeau servi tel quel (`reset` du nouveau mot de passe, décision 2026-11-28-actions-sous-formulaire) : il
      // repart en booléen, pas en texte ; sinon, comme un texte.
      if (typeof field.default === 'boolean') {
        return field.default;
      }

      return field.default === null || field.default === undefined ? '' : String(field.default);
    default:
      return field.default === null || field.default === undefined ? '' : String(field.default);
  }
}

/** Clé du pays d'un champ téléphone. */
export function countryKey(name: string): string {
  return `${name}_country`;
}

export function initialValues(definition: FormDefinition): FormValues {
  return Object.fromEntries(
    definition.fields.flatMap((field): [string, FieldValue][] => {
      if (field.type === 'phone') {
        // Valeur par défaut d'un téléphone : `{ country, number }`.
        const phone = (field.default ?? {}) as { country?: string | null; number?: string | null };

        return [
          [field.name, phone.number ?? ''],
          [countryKey(field.name), phone.country ?? ''],
        ];
      }

      return [[field.name, initialValue(field)]];
    }),
  );
}

/** Le champ est-il affiché ? Non si l'une de ses conditions (`visible_when`, `visible_when_also`) n'est pas remplie. */
export function isVisible(field: FormFieldDefinition, values: FormValues): boolean {
  const conditions = [...(field.visible_when ? [field.visible_when] : []), ...(field.visible_when_also ?? [])];

  return conditions.every((condition) => conditionMet(condition, values));
}

/** L'étape est-elle affichée ? Non si l'une de ses conditions n'est pas remplie (décision 2026-12-06-vente-arbitrages-audit). */
export function isStepVisible(step: FormStep, values: FormValues): boolean {
  return (step.visible_when ?? []).every((condition) => conditionMet(condition, values));
}

/** Une condition remplie par ces valeurs ? Une case vaut « true » ou « false » (décision 2026-11-19-charges-meuble-surface-facultative). */
export function conditionMet(condition: VisibilityCondition, values: FormValues): boolean {
  const expected = condition.values ?? [condition.value];
  const current = values[condition.field];
  // Une liste (des puces) : rien de choisi vaut « vide » ; sinon, chaque choix doit être attendu (décision
  // 2026-11-26-filtres-en-puces).
  if (Array.isArray(current)) {
    const chosen = current.map(String);

    return chosen.length === 0 ? expected.includes('') : chosen.every((item) => expected.includes(item));
  }

  return expected.includes(String(current ?? ''));
}

/**
 * Les options d'une liste dépendante (`depends_on`) : celles dont le parent est la valeur choisie dans le champ
 * parent (la région du pays ; le statut du type de notification, décision
 * 2026-11-24-notifications-types-reservation-partenaire) ; un parent en puces : celles de chacune de ses valeurs.
 */
export function dependentOptions(field: FormFieldDefinition, values: FormValues): FieldOption[] {
  if (!field.depends_on) {
    return field.options;
  }
  const value = values[field.depends_on];
  // Des puces sans rien de coché : toutes les options, comme le serveur, qui les accepte toutes (« Transaction » sans bien
  // choisi, décision 2026-12-06-filtres-comme-le-formulaire).
  if (Array.isArray(value) && value.length === 0) {
    return field.options;
  }
  // Des puces : les options de chaque valeur choisie (décision 2026-11-26-filtre-type-en-puces).
  const parents = Array.isArray(value) ? value.map(String) : [String(value ?? '')];

  // Une option à plusieurs parents (`parents`) appartient à chacun (décision 2026-12-06-vente-arbitrages-audit).
  return field.options.filter((option) => {
    const own = option.parents ?? (option.parent !== undefined && option.parent !== null ? [String(option.parent)] : []);

    return own.some((parent) => parents.includes(parent));
  });
}

/**
 * Ce qui part à l'API : tout sauf les champs en lecture seule et ceux que leur
 * condition masque (un téléphone ne part pas non plus avec son pays). Un champ
 * verrouillé (`locked`), lui, part.
 */
export function submittedValues(definition: FormDefinition, values: FormValues): FormValues {
  const skipped = new Set(
    definition.fields
      .filter((field) => field.readonly || !isVisible(field, values))
      .flatMap((field) => (field.type === 'phone' ? [field.name, countryKey(field.name)] : [field.name])),
  );

  return Object.fromEntries(Object.entries(values).filter(([name]) => !skipped.has(name)));
}

/** Premier message d'erreur de l'API pour un champ (un groupe de cases reçoit aussi `tags.1`…). */
export function fieldError(errors: Record<string, string[]>, name: string): string | undefined {
  return errors[name]?.[0] ?? Object.entries(errors).find(([key]) => key.startsWith(`${name}.`))?.[1][0];
}

/**
 * Un fichier en cours d'envoi : sa place est tenue dans la valeur du champ par un
 * identifiant provisoire, remplacé par celui de l'API à la fin de l'envoi.
 */
export const PENDING_UPLOAD = 'pending:';

/** Un envoi de fichier est-il en cours ? L'étape et l'enregistrement attendent. */
export function hasPendingUploads(values: FormValues): boolean {
  return Object.values(values).some((value) => Array.isArray(value) && value.some((item) => typeof item === 'string' && item.startsWith(PENDING_UPLOAD)));
}
