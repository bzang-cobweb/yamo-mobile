import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ApiError, NetworkError } from '@/shared/api/errors';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { DynamicForm } from '../components/DynamicForm';
import { formService } from '../services/FormService';
import type { FormDefinition, FormFieldDefinition } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('../services/FormService', () => ({ formService: { validateStep: jest.fn() } }));
// La barre fixe de l'écran, pour un test ; aucune sinon.
let mockFooter: { set: jest.Mock; reveal: jest.Mock } | null = null;
jest.mock('@/shared/components/FixedFooterLayout', () => ({
  ...jest.requireActual('@/shared/components/FixedFooterLayout'),
  useFixedFooter: () => mockFooter,
}));

function field(overrides: Partial<FormFieldDefinition> & Pick<FormFieldDefinition, 'name' | 'type'>): FormFieldDefinition {
  return { label: overrides.name, placeholder: null, help: null, required: false, readonly: false, depends_on: null, default: null, options: [], ...overrides };
}

/** Comme l'inscription : trois étapes. */
const register: FormDefinition = {
  name: 'auth.register',
  title: 'Créer un compte',
  subtitle: null,
  submit: { label: 'Créer mon compte' },
  fields: [
    field({ name: 'name', type: 'text' }),
    field({ name: 'gender', type: 'select', options: [{ value: 'female', label: 'Femme' }] }),
    field({ name: 'email', type: 'email' }),
    field({ name: 'password', type: 'password' }),
  ],
  steps: [
    { title: 'Vous', fields: ['name', 'gender'] },
    { title: 'Vous joindre', subtitle: 'Un e-mail, un téléphone ou les deux.', fields: ['email'] },
    { title: null, fields: ['password'] },
  ],
};

async function renderForm(onSubmit = jest.fn().mockResolvedValue(undefined)) {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <DynamicForm definition={register} onSubmit={onSubmit} />
    </I18nContext.Provider>,
  );

  return onSubmit;
}

describe('DynamicForm à étapes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('affiche une étape à la fois, avec sa progression et « Suivant »', async () => {
    await renderForm();

    expect(screen.getByTestId('form-step-progress')).toHaveTextContent('Étape 1 sur 3');
    expect(screen.getByTestId('form-step-title')).toHaveTextContent('Vous');
    expect(screen.queryByTestId('form-step-subtitle')).toBeNull();
    expect(screen.getByTestId('field-name')).toBeOnTheScreen();
    expect(screen.queryByTestId('field-email')).toBeNull();
    expect(screen.getByTestId('form-submit')).toHaveTextContent('Continuer');
    expect(screen.queryByTestId('form-previous')).toBeNull();
  });

  it('une étape peut servir le libellé de son bouton (« Prendre ce pack ») ; la dernière garde celui de l’envoi', async () => {
    jest.mocked(formService.validateStep).mockResolvedValue(null);
    const steps = [{ ...register.steps![0], next_label: 'Prendre ce pack' }, ...register.steps!.slice(1)];
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, steps }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(screen.getByTestId('form-submit')).toHaveTextContent('Prendre ce pack');

    await fireEvent.press(screen.getByTestId('form-submit'));
    // L'étape suivante, sans libellé servi : « Suivant ».
    await waitFor(() => expect(screen.getByTestId('form-submit')).toHaveTextContent('Continuer'));
  });

  it('`inline_submit` : le bouton de cette étape sous ses champs, celui des autres dans la barre fixe', async () => {
    jest.mocked(formService.validateStep).mockResolvedValue(null);
    const steps = [{ ...register.steps![0], inline_submit: true }, ...register.steps!.slice(1)];
    const footer = { set: jest.fn(), reveal: jest.fn() };
    mockFooter = footer;
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, steps }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    // Dans le contenu : la barre ne reçoit pas de bouton.
    expect(screen.getByTestId('form-submit')).toHaveTextContent('Continuer');
    expect(footer.set.mock.calls.filter(([, node]) => node !== null)).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('form-submit'));
    // L'étape suivante : son bouton dans la barre.
    await waitFor(() => expect(footer.set.mock.calls.some(([, node]) => node !== null)).toBe(true));
    mockFooter = null;
  });

  it.each([
    ['le réseau coupé', () => new NetworkError('offline'), null],
    ['une erreur sans champ', () => new ApiError(429, 'Trop de tentatives.', {}), 'Trop de tentatives.'],
    ['une erreur sur un champ caché', () => new ApiError(422, 'Invalid', { answer: ['Déjà répondu.'] }), 'Déjà répondu.'],
  ])('défile jusqu’au message, que la barre du bouton cacherait : %s', async (_case, error, text) => {
    const footer = { set: jest.fn(), reveal: jest.fn() };
    mockFooter = footer;
    const definition = { ...register, steps: [], fields: [field({ name: 'answer', type: 'hidden', default: 'accept' }), field({ name: 'name', type: 'text' })], submit: { label: 'Envoyer', inline: true } };
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={definition} onSubmit={jest.fn().mockRejectedValue(error())} />
      </I18nContext.Provider>,
    );
    await fireEvent.press(screen.getByTestId('form-submit'));

    const message = await screen.findByTestId('form-message');
    if (text !== null) {
      expect(message).toHaveTextContent(text);
    }
    await waitFor(() => expect(footer.reveal).toHaveBeenCalledTimes(1));
    expect(footer.reveal.mock.calls[0][0]).not.toBeNull();
    mockFooter = null;
  });

  it('montre ce que l’API rend de l’étape en tête de la suivante, l’oublie en revenant et le refait en avançant', async () => {
    const total = (value: string) => ({ text: 'Du 4 au 11 janv. · 2 voyageurs', lines: [{ label: 'Caution', value: '100 FCFA', strong: false }, { label: 'Total', value, strong: true }] });
    jest.mocked(formService.validateStep).mockResolvedValueOnce(total('257 500 FCFA')).mockResolvedValueOnce(total('300 000 FCFA'));
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    // La seconde étape n'a aucun champ : seulement à lire, puis envoyer.
    const steps = [{ title: null, fields: ['name', 'gender', 'email', 'password'] }, { title: 'Récapitulatif', fields: [] }];
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, steps, step_progress: false }} onSubmit={onSubmit} />
      </I18nContext.Provider>,
    );
    expect(screen.queryByTestId('form-step-summary')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('field-name'), 'marie');
    await fireEvent.press(screen.getByTestId('form-submit'));

    await waitFor(() => expect(screen.getByTestId('form-step-title')).toHaveTextContent('Récapitulatif'));
    expect(screen.queryByTestId('form-step-progress')).toBeNull();
    expect(screen.getByTestId('form-step-summary-text')).toHaveTextContent('Du 4 au 11 janv. · 2 voyageurs');
    expect(screen.getByTestId('form-step-summary-line-1')).toHaveTextContent('Total257 500 FCFA');
    expect(screen.queryByTestId('field-name')).toBeNull();

    await fireEvent.press(screen.getByTestId('form-previous'));
    expect(screen.queryByTestId('form-step-summary')).toBeNull();
    expect(screen.getByTestId('field-name').props.value).toBe('marie');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('form-step-summary-line-1')).toHaveTextContent('Total300 000 FCFA'));

    // Le dernier bouton envoie tout ce qui a été saisi.
    expect(screen.getByTestId('form-submit')).toHaveTextContent('Créer mon compte');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'marie' })));
  });

  it('trois étapes : revenir à la deuxième remontre ce qu’elle donnait à lire', async () => {
    const summary = { text: null, lines: [{ label: 'Total', value: '100 FCFA', strong: true }] };
    jest.mocked(formService.validateStep).mockResolvedValueOnce(summary).mockResolvedValueOnce(null);
    await renderForm();
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('form-step-summary')).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('field-password')).toBeOnTheScreen());
    expect(screen.queryByTestId('form-step-summary')).toBeNull();
    await fireEvent.press(screen.getByTestId('form-previous'));
    expect(screen.getByTestId('form-step-summary-line-0')).toHaveTextContent('Total100 FCFA');
  });

  it('`intro_first_step` : le sous-titre et la description à la première étape seulement', async () => {
    jest.mocked(formService.validateStep).mockResolvedValue(null);
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, subtitle: '2 packs disponibles', description: 'Aucune place.', intro_first_step: true }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(screen.getByTestId('form-subtitle')).toHaveTextContent('2 packs disponibles');
    expect(screen.getByTestId('form-description')).toHaveTextContent('Aucune place.');

    await fireEvent.changeText(screen.getByTestId('field-name'), 'marie');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('form-step-title')).toHaveTextContent('Vous joindre'));
    expect(screen.queryByTestId('form-subtitle')).toBeNull();
    expect(screen.queryByTestId('form-description')).toBeNull();
  });

  it('`submit_when_filled` : le bouton de l’étape une fois le champ rempli', async () => {
    const steps = [{ ...register.steps![0], submit_when_filled: 'name' }, ...register.steps!.slice(1)];
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, steps }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(screen.queryByTestId('form-submit')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('field-name'), 'marie');
    expect(screen.getByTestId('form-submit')).toHaveTextContent('Continuer');
    await fireEvent.changeText(screen.getByTestId('field-name'), '');
    expect(screen.queryByTestId('form-submit')).toBeNull();
  });

  it('`step_progress: false` : pas de « Étape 1 sur 3 »', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, step_progress: false }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(screen.queryByTestId('form-step-progress')).toBeNull();
    expect(screen.getByTestId('form-step-title')).toHaveTextContent('Vous');
  });

  it('les champs d’une étape suivent l’ordre de l’étape, pas celui du formulaire', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, steps: [{ title: 'Vous', fields: ['gender', 'name'] }, ...register.steps!.slice(1)] }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );

    expect(screen.getAllByTestId(/^field-(name|gender)$/).map((node) => node.props.testID)).toEqual(['field-gender', 'field-name']);
  });

  it('le titre d’étape suit l’alignement de la définition : centré, ou à gauche par défaut', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...register, title_align: 'center' }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('form-step-title').props.style).textAlign).toBe('center');

    await renderForm();
    expect(StyleSheet.flatten(screen.getByTestId('form-step-title').props.style).textAlign).toBe('left');
  });

  it('« Suivant » fait valider l’étape par l’API avec ses seuls champs, puis avance', async () => {
    jest.mocked(formService.validateStep).mockResolvedValue(null);
    const onSubmit = await renderForm();

    await fireEvent.changeText(screen.getByTestId('field-name'), 'marie');
    await fireEvent.press(screen.getByTestId('form-submit'));

    await waitFor(() => expect(screen.getByTestId('form-step-progress')).toHaveTextContent('Étape 2 sur 3'));
    expect(formService.validateStep).toHaveBeenCalledWith('auth.register', 1, { name: 'marie', gender: '' }, undefined);
    expect(screen.getByTestId('field-email')).toBeOnTheScreen();
    expect(screen.getByTestId('form-step-subtitle')).toHaveTextContent('Un e-mail, un téléphone ou les deux.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('une étape dont la condition n’est pas remplie est sautée ; l’API valide l’étape par son rang (décision 2026-12-06-vente-arbitrages-audit)', async () => {
    jest.mocked(formService.validateStep).mockResolvedValue(null);
    const offer: FormDefinition = {
      ...register,
      fields: [
        field({ name: 'transaction', type: 'segmented', default: 'sale', options: [{ value: 'rent', label: 'Louer' }, { value: 'sale', label: 'Vendre' }] }),
        field({ name: 'rules', type: 'text', visible_when: { field: 'transaction', value: 'rent', values: ['rent'] } }),
        field({ name: 'city', type: 'text' }),
      ],
      steps: [
        { title: 'Présentation', fields: ['transaction'] },
        { title: 'Règles', fields: ['rules'], visible_when: [{ field: 'transaction', value: 'rent', values: ['rent'] }] },
        { title: 'Localisation', fields: ['city'] },
      ],
    };
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={offer} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('form-step-progress')).toHaveTextContent('Étape 1 sur 2');
    await fireEvent.press(screen.getByTestId('form-submit'));

    await waitFor(() => expect(screen.getByTestId('form-step-title')).toHaveTextContent('Localisation'));
    expect(formService.validateStep).toHaveBeenCalledWith('auth.register', 1, { transaction: 'sale' }, undefined);
  });

  it('une étape refusée reste affichée avec ses erreurs', async () => {
    jest.mocked(formService.validateStep).mockRejectedValue(new ApiError(422, 'invalide', { name: ['Ce pseudonyme est déjà pris.'] }));
    await renderForm();

    await fireEvent.press(screen.getByTestId('form-submit'));

    await waitFor(() => expect(screen.getByText('Ce pseudonyme est déjà pris.')).toBeOnTheScreen());
    expect(screen.getByTestId('form-step-progress')).toHaveTextContent('Étape 1 sur 3');
  });

  it('« Précédent » revient sans rien perdre ; la dernière étape envoie tout', async () => {
    jest.mocked(formService.validateStep).mockResolvedValue(null);
    const onSubmit = await renderForm();

    await fireEvent.changeText(screen.getByTestId('field-name'), 'marie');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('field-email')).toBeOnTheScreen());

    await fireEvent.press(screen.getByTestId('form-previous'));
    expect(screen.getByTestId('field-name')).toHaveDisplayValue('marie');

    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('field-email')).toBeOnTheScreen());
    await fireEvent.changeText(screen.getByTestId('field-email'), 'marie@example.com');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await waitFor(() => expect(screen.getByTestId('field-password')).toBeOnTheScreen());

    expect(screen.getByTestId('form-submit')).toHaveTextContent('Créer mon compte');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'marie', gender: '', email: 'marie@example.com', password: 'secret' }));
    expect(formService.validateStep).toHaveBeenCalledTimes(3);
  });
});
