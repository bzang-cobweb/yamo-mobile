import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { MultiSelectField } from '../components/fields/MultiSelectField';
import { RadioField } from '../components/fields/RadioField';
import { SEARCHABLE_LIMIT, SelectField } from '../components/fields/SelectField';
import type { FormFieldDefinition } from '../types';

// Les panneaux qui montent du bas (`BottomSheet`), dont la fenêtre de choix : leurs marges de fenêtre.
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});

// Un choix facultatif se retire (décision 2026-11-21-choix-facultatif-effacable) : « Non-fumeurs », « Animaux »…
function field(type: 'select' | 'radio', required: boolean): FormFieldDefinition {
  return {
    name: 'smoking', type, label: 'Fumeurs acceptés', placeholder: null, help: null, required, readonly: false, depends_on: null, default: null,
    options: [{ value: 'yes', label: 'Oui' }, { value: 'no', label: 'Non' }],
  };
}

async function show(element: React.ReactElement) {
  await render(<I18nContext.Provider value={TEST_I18N}>{element}</I18nContext.Provider>);
}

describe('un choix facultatif', () => {
  it('liste déroulante : « Aucun » en tête retire la valeur', async () => {
    const onChange = jest.fn();
    await show(<SelectField field={field('select', false)} value="no" onChange={onChange} />);

    await fireEvent.press(screen.getByTestId('field-smoking'));
    expect(screen.getByTestId('field-smoking-option-none')).toHaveTextContent('Aucun');
    await fireEvent.press(screen.getByTestId('field-smoking-option-none'));

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('liste déroulante qui a déjà une option vide (« Tous » d’un filtre) : pas de « Aucun » en plus', async () => {
    const definition = field('select', false);
    await show(<SelectField field={{ ...definition, options: [{ value: '', label: 'Tous' }, ...definition.options] }} value="" onChange={jest.fn()} />);

    await fireEvent.press(screen.getByTestId('field-smoking'));

    expect(screen.queryByTestId('field-smoking-option-none')).toBeNull();
  });

  it('liste déroulante obligatoire : pas de « Aucun »', async () => {
    await show(<SelectField field={field('select', true)} value="no" onChange={jest.fn()} />);

    await fireEvent.press(screen.getByTestId('field-smoking'));

    expect(screen.queryByTestId('field-smoking-option-none')).toBeNull();
  });

  it('boutons radio : un second toucher décoche, sauf si obligatoire', async () => {
    const onChange = jest.fn();
    await show(<RadioField field={field('radio', false)} value="no" onChange={onChange} />);
    await fireEvent.press(screen.getByTestId('field-smoking-option-no'));
    expect(onChange).toHaveBeenLastCalledWith('');
    await fireEvent.press(screen.getByTestId('field-smoking-option-yes'));
    expect(onChange).toHaveBeenLastCalledWith('yes');
  });

  it('boutons radio obligatoires : l’option cochée le reste', async () => {
    const onChange = jest.fn();
    await show(<RadioField field={field('radio', true)} value="no" onChange={onChange} />);
    await fireEvent.press(screen.getByTestId('field-smoking-option-no'));

    expect(onChange).toHaveBeenLastCalledWith('no');
  });
});

describe('la fenêtre de choix (décision 2026-11-27-select-images)', () => {
  it('un panneau à la hauteur de son contenu ; une option avec une image l’affiche devant son libellé', async () => {
    const definition = field('select', true);
    await show(
      <SelectField
        field={{ ...definition, options: [{ value: 'yes', label: 'Oui', hint: 'Rue Joss, Douala', image: 'https://example.test/studio.jpg' }, { value: 'no', label: 'Non' }] }}
        value="no"
        onChange={jest.fn()}
      />,
    );

    await fireEvent.press(screen.getByTestId('field-smoking'));
    expect(screen.getByTestId('field-smoking-options-header')).toHaveTextContent('Fumeurs acceptés');
    expect(StyleSheet.flatten(screen.getByTestId('field-smoking-options').props.style)).toMatchObject({ marginTop: 'auto', flexShrink: 1 });
    expect(screen.getByTestId('field-smoking-option-yes-image').props.source).toEqual([{ uri: 'https://example.test/studio.jpg' }]);
    expect(screen.queryByTestId('field-smoking-option-no-image')).toBeNull();
    // Avec une photo, sa deuxième ligne sous son libellé (l'adresse d'une offre, décision web 2026-12-14-selecteur-offres-ouvert).
    expect(screen.getByTestId('field-smoking-option-yes-hint')).toHaveTextContent('Rue Joss, Douala');
  });

  it('un champ à rechercher avec dix options au plus : pas de recherche (décision 2026-11-29-recherche-au-dela-de-dix)', async () => {
    const definition = field('select', true);
    const regions = Array.from({ length: 8 }, (_, index) => ({ value: `r${index}`, label: `Région ${index}` }));
    await show(<SelectField field={{ ...definition, searchable: true, options: [...definition.options, ...regions] }} value="no" onChange={jest.fn()} />);

    await fireEvent.press(screen.getByTestId('field-smoking'));
    expect(screen.getByTestId('field-smoking-option-r0')).toBeTruthy();
    expect(screen.queryByTestId('field-smoking-search')).toBeNull();
  });

  it('la recherche ne réduit pas le panneau : sa hauteur d’ouverture reste (décision 2026-11-27-select-hauteur-stable)', async () => {
    const definition = field('select', true);
    // Plus de dix options : la recherche s'affiche (décision 2026-11-29-recherche-au-dela-de-dix).
    const extra = Array.from({ length: 10 }, (_, index) => ({ value: `x${index}`, label: `Choix ${index}` }));
    await show(<SelectField field={{ ...definition, searchable: true, search_limit: 20, options: [...definition.options, ...extra] }} value="no" onChange={jest.fn()} />);

    await fireEvent.press(screen.getByTestId('field-smoking'));
    // Une loupe devant la recherche (décision 2026-11-27-select-loupe).
    expect(screen.getByTestId('field-smoking-search-icon')).toBeTruthy();
    await fireEvent(screen.getByTestId('field-smoking-options-body'), 'layout', { nativeEvent: { layout: { width: 400, height: 320 } } });
    await fireEvent.changeText(screen.getByTestId('field-smoking-search'), 'Ou');
    // Moins d'options : une hauteur mesurée plus petite ne la change pas.
    await fireEvent(screen.getByTestId('field-smoking-options-body'), 'layout', { nativeEvent: { layout: { width: 400, height: 120 } } });
    expect(screen.queryByTestId('field-smoking-option-no')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('field-smoking-options-body').props.style)).toMatchObject({ minHeight: 320 });
  });

  it('au plus SEARCHABLE_LIMIT options à rechercher ; la limite servie par le champ la remplace (décision 2026-11-27-select-limite)', async () => {
    const many = Array.from({ length: 30 }, (_, index) => ({ value: `v${index}`, label: `Option ${index}` }));
    const definition = { ...field('select', true), options: many, searchable: true };
    const { unmount } = await render(<I18nContext.Provider value={TEST_I18N}><SelectField field={definition} value="" onChange={jest.fn()} /></I18nContext.Provider>);
    await fireEvent.press(screen.getByTestId('field-smoking'));
    expect(screen.getAllByTestId(/^field-smoking-option-v\d+$/)).toHaveLength(SEARCHABLE_LIMIT);
    await unmount();

    await show(<SelectField field={{ ...definition, search_limit: 25 }} value="" onChange={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('field-smoking'));
    expect(screen.getAllByTestId(/^field-smoking-option-v\d+$/)).toHaveLength(25);
  });

  it('fermée : une flèche, sauf en lecture seule', async () => {
    await show(<SelectField field={field('select', true)} value="no" onChange={jest.fn()} />);
    expect(screen.getByTestId('field-smoking-chevron')).toBeTruthy();
  });

  it('en lecture seule : pas de flèche', async () => {
    await show(<SelectField field={{ ...field('select', true), readonly: true }} value="no" onChange={jest.fn()} />);
    expect(screen.queryByTestId('field-smoking-chevron')).toBeNull();
  });
});

describe('des boutons radio en cartes (décision 2026-12-04-abonnements-en-cartes)', () => {
  const cards: FormFieldDefinition = {
    name: 'subscription', type: 'radio', label: 'Abonnement', placeholder: null, help: null, required: true, readonly: false, depends_on: null, default: null,
    display: 'cards',
    options: [{ value: '1', label: '1 mois', hint: '5 000 FCFA' }, { value: '3', label: '3 mois', hint: 'Gratuit' }],
  };

  it('une carte par option : le libellé, le complément dessous ; la choisie entourée de la couleur principale', async () => {
    const onChange = jest.fn();
    await show(<RadioField field={cards} value="3" onChange={onChange} />);

    expect(screen.getByTestId('field-subscription-option-1')).toHaveTextContent('1 mois5 000 FCFA');
    expect(screen.getByTestId('field-subscription-option-1-hint')).toHaveTextContent('5 000 FCFA');
    expect(screen.getByTestId('field-subscription-option-1').props.accessibilityLabel).toBe('1 mois, 5 000 FCFA');
    const chosen = StyleSheet.flatten(screen.getByTestId('field-subscription-option-3').props.style);
    const other = StyleSheet.flatten(screen.getByTestId('field-subscription-option-1').props.style);
    expect(chosen).toMatchObject({ borderWidth: 2, borderRadius: 12, borderColor: '#7B5CFA' });
    expect(other.borderColor).not.toBe('#7B5CFA');

    // Un seul choix : toucher une autre carte la choisit ; obligatoire, la choisie ne se décoche pas.
    await fireEvent.press(screen.getByTestId('field-subscription-option-1'));
    expect(onChange).toHaveBeenLastCalledWith('1');
    await fireEvent.press(screen.getByTestId('field-subscription-option-3'));
    expect(onChange).toHaveBeenLastCalledWith('3');
  });

  it('sans `display` : les boutons simples, sans carte', async () => {
    await show(<RadioField field={{ ...cards, display: null }} value="3" onChange={jest.fn()} />);

    expect(StyleSheet.flatten(screen.getByTestId('field-subscription-option-3').props.style).borderWidth).toBeUndefined();
    expect(screen.queryByTestId('field-subscription-option-1-hint')).toBeNull();
  });
});

describe('le choix multiple dans la fenêtre du sélecteur (décision web 2026-12-14-selecteur-offres-ouvert)', () => {
  it('un choix multiple à rechercher ou en photos : les options à cocher, « Valider » rend les choix dans leur ordre', async () => {
    const onChange = jest.fn();
    const definition: FormFieldDefinition = {
      ...field('select', true),
      name: 'offers',
      type: 'multiselect',
      searchable: true,
      options: [
        { value: '1', label: 'Studio', hint: 'Rue Joss, Douala', image: 'https://example.test/1.jpg' },
        { value: '2', label: 'Chambre', image: 'https://example.test/2.jpg' },
        { value: '3', label: 'Maison' },
      ],
    };
    await show(<MultiSelectField field={definition} value={['3']} onChange={onChange} />);

    await fireEvent.press(screen.getByTestId('field-offers'));
    // La fenêtre du sélecteur, la photo et l'adresse de chaque offre ; « Maison » déjà cochée.
    expect(screen.getByTestId('field-offers-option-1-hint')).toHaveTextContent('Rue Joss, Douala');
    expect(screen.getByTestId('field-offers-option-3').props.accessibilityState).toMatchObject({ selected: true });
    // Toucher coche ou décoche, sans fermer ; « Valider » rend les choix.
    await fireEvent.press(screen.getByTestId('field-offers-option-2'));
    await fireEvent.press(screen.getByTestId('field-offers-option-1'));
    await fireEvent.press(screen.getByTestId('field-offers-option-3'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('field-offers-confirm'));
    expect(onChange).toHaveBeenCalledWith(['1', '2']);
  });
});

describe('le choix multiple ouvert dans le formulaire (décision web 2026-12-15-selecteur-dans-le-panneau)', () => {
  it('`display: list` : sa recherche et ses offres à cocher dans le formulaire, sans fenêtre ; toucher coche ou décoche', async () => {
    const onChange = jest.fn();
    const definition: FormFieldDefinition = {
      ...field('select', true),
      name: 'offers',
      type: 'multiselect',
      searchable: true,
      display: 'list',
      // La recherche dès deux options (servi).
      search_from: 2,
      options: [
        { value: '1', label: 'Studio', hint: 'Rue Joss, Douala', image: 'https://example.test/1.jpg' },
        { value: '2', label: 'Chambre', hint: 'Akwa, Douala' },
      ],
    };
    await show(<MultiSelectField field={definition} value={['2']} onChange={onChange} />);

    // Ouvert d'emblée : pas de champ qui ouvre une fenêtre.
    expect(screen.queryByTestId('field-offers-options')).toBeNull();
    expect(screen.getByTestId('field-offers-option-1-hint')).toHaveTextContent('Rue Joss, Douala');
    expect(screen.getByTestId('field-offers-option-2').props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('field-offers-option-1'));
    expect(onChange).toHaveBeenLastCalledWith(['1', '2']);
    // La recherche, sur le nom et l'adresse.
    await fireEvent.changeText(screen.getByTestId('field-offers-search'), 'akwa');
    expect(screen.queryByTestId('field-offers-option-1')).toBeNull();
    expect(screen.getByTestId('field-offers-option-2')).toBeOnTheScreen();
  });
});

describe('la recherche d’une liste à partir d’un nombre d’options (« passé en paramètre par défaut 10 »)', () => {
  const list = (count: number, searchFrom?: number): FormFieldDefinition => ({
    ...field('select', true),
    name: 'offers',
    type: 'multiselect',
    searchable: true,
    display: 'list',
    ...(searchFrom === undefined ? {} : { search_from: searchFrom }),
    options: Array.from({ length: count }, (_, index) => ({ value: String(index), label: `Offre ${index}` })),
  });

  it('sans valeur servie : à partir de 10 options', async () => {
    await show(<MultiSelectField field={list(9)} value={[]} onChange={jest.fn()} />);
    expect(screen.queryByTestId('field-offers-search')).toBeNull();
    await show(<MultiSelectField field={list(10)} value={[]} onChange={jest.fn()} />);
    expect(screen.getByTestId('field-offers-search')).toBeOnTheScreen();
  });

  it('servie : à partir de ce nombre', async () => {
    await show(<MultiSelectField field={list(3, 4)} value={[]} onChange={jest.fn()} />);
    expect(screen.queryByTestId('field-offers-search')).toBeNull();
    await show(<MultiSelectField field={list(4, 4)} value={[]} onChange={jest.fn()} />);
    expect(screen.getByTestId('field-offers-search')).toBeOnTheScreen();
  });
});

describe('une liste en lecture seule (décision web 2026-12-16-prendre-un-pack-depuis-une-offre)', () => {
  it('`readonly` : les options s’affichent, sans coche, et ne se cochent pas', async () => {
    const onChange = jest.fn();
    const definition: FormFieldDefinition = {
      ...field('select', true),
      name: 'packs',
      type: 'multiselect',
      display: 'list',
      readonly: true,
      options: [{ value: '1', label: 'Les stars', hint: '1/1 offre' }],
    };
    await show(<MultiSelectField field={definition} value={[]} onChange={onChange} />);

    expect(screen.getByTestId('field-packs-option-1-hint')).toHaveTextContent('1/1 offre');
    expect(screen.queryByTestId('field-packs-option-1-mark')).toBeNull();
    await fireEvent.press(screen.getByTestId('field-packs-option-1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('le nombre maximal de choix (décision web 2026-12-15-selecteur-dans-le-panneau)', () => {
  it('`max_selected` atteint : les autres options, grisées, ne se cochent plus ; décocher reste possible', async () => {
    const onChange = jest.fn();
    const definition: FormFieldDefinition = {
      ...field('select', true),
      name: 'offers',
      type: 'multiselect',
      display: 'list',
      max_selected: 2,
      options: [{ value: '1', label: 'Studio' }, { value: '2', label: 'Chambre' }, { value: '3', label: 'Villa' }],
    };
    await show(<MultiSelectField field={definition} value={['1', '2']} onChange={onChange} />);

    expect(screen.getByTestId('field-offers-option-3').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByTestId('field-offers-option-3'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('field-offers-option-1'));
    expect(onChange).toHaveBeenLastCalledWith(['2']);
  });

  it('un seul choix (« Choisir un pack ») : toucher une autre option remplace le choix, rien n’est grisé', async () => {
    const onChange = jest.fn();
    const definition: FormFieldDefinition = {
      ...field('select', true),
      name: 'subscription',
      type: 'multiselect',
      display: 'list',
      max_selected: 1,
      options: [{ value: 'pack.1', label: 'Essos' }, { value: 'pack.2', label: 'Les terrains à vendre' }],
    };
    await show(<MultiSelectField field={definition} value={['pack.1']} onChange={onChange} />);

    expect(screen.getByTestId('field-subscription-option-pack.2').props.accessibilityState).toMatchObject({ disabled: false });
    // Un rond, plein une fois coché (« la sélection n'est pas très visible »).
    expect(StyleSheet.flatten(screen.getByTestId('field-subscription-option-pack.1-mark').props.style)).toMatchObject({ borderRadius: 11 });
    expect(StyleSheet.flatten(screen.getByTestId('field-subscription-option-pack.1-mark').props.style).backgroundColor).not.toBe('transparent');
    expect(StyleSheet.flatten(screen.getByTestId('field-subscription-option-pack.2-mark').props.style).backgroundColor).toBe('transparent');
    await fireEvent.press(screen.getByTestId('field-subscription-option-pack.2'));
    expect(onChange).toHaveBeenLastCalledWith(['pack.2']);
    // Le pack coché, touché : décoché (le formulaire, obligatoire, le redemande).
    await fireEvent.press(screen.getByTestId('field-subscription-option-pack.1'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});
