import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking, StyleSheet } from 'react-native';

import { profileFormService } from '@/features/auth/services/ProfileFormService';
import { SuccessHandlersContext } from '@/features/auth/utils/after-success';
import { verifyByCode } from '@/features/auth/utils/code-page';
import { ApiError } from '@/shared/api/errors';
import { currentToast, hideToast } from '@/shared/components/Toast';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { DynamicForm } from '../components/DynamicForm';
import { FormLoader } from '../components/FormLoader';
import type { FormAction, FormDefinition, FormTarget, FormValues } from '../types';

// Les actions servies sous un formulaire (décision 2026-11-28-actions-sous-formulaire) : un lien qui appelle une
// route et suit la suite servie, un bouton qui ouvre un panneau de choix, une action qui ouvre un formulaire.
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('@/features/auth/services/ProfileFormService', () => ({
  ...jest.requireActual<typeof import('@/features/auth/services/ProfileFormService')>('@/features/auth/services/ProfileFormService'),
  profileFormService: { submit: jest.fn() },
}));
jest.mock('@/features/auth/utils/code-page', () => ({ verifyByCode: jest.fn() }));

const mockGetForm = jest.fn();
jest.mock('../services/FormService', () => ({ formService: { get: (...args: unknown[]) => mockGetForm(...args) } }));

const SENT = 'Code renvoyé.';

const resend: FormAction = {
  type: 'link',
  key: 'resend',
  label: 'Envoyer un nouveau code',
  prefix: "Vous ne l'avez pas reçu ?",
  submission: { method: 'POST', endpoint: '/v1/auth/codes/resend', destructive: false, success: { action: 'stay', message: SENT }, body: { challenge: 'abc' } },
};

const forgot: FormAction = {
  type: 'link',
  key: 'forgot-password',
  label: 'Mot de passe oublié ?',
  form: { name: 'auth.session.new-password', params: { challenge: 'abc', reset: 1 } },
};

const more: FormAction = { type: 'button', key: 'more', label: 'Autre moyen', form: forgot.form };

function action(key: string, success: { action: string; message: string }): FormAction {
  return { type: 'link', key, label: key, submission: { method: 'POST', endpoint: '/v1/things', destructive: false, success } };
}

function definition(actions?: FormAction[], title = 'Version 1', titleAlign?: 'center' | 'start'): FormDefinition {
  return {
    name: 'test.form',
    title,
    ...(titleAlign ? { title_align: titleAlign } : {}),
    subtitle: null,
    fields: [{ name: 'code', type: 'code', label: 'Code', placeholder: null, help: null, required: true, default: null, options: [] }],
    links: [{ label: 'Un lien', form: 'test.other' }],
    after_submit: actions,
    submit: { label: 'Valider', inline: true },
  };
}

async function show(actions: FormAction[] | undefined, props: { onOpenForm?: (target: FormTarget, values: FormValues) => void; onReloadForm?: () => void } = {}) {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <DynamicForm definition={definition(actions)} onSubmit={jest.fn()} {...props} />
    </I18nContext.Provider>,
  );
}

describe('FormActions : les actions sous un formulaire', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    hideToast();
  });

  it('une action qui demande avant, en rouge : la question, puis l’envoi ; annulée, rien (décision 2026-12-05-membre-formulaire-servi)', async () => {
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'none' });
    const remove: FormAction = { ...action('remove', { action: 'stay', message: 'Membre retiré.' }), label: 'Retirer du groupe', confirm: 'Retirer ce membre du groupe ?', destructive: true };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await show([remove]);

    expect(StyleSheet.flatten(screen.getByText('Retirer du groupe').props.style)).toMatchObject({ color: '#d93025' });
    await fireEvent.press(screen.getByTestId('form-action-remove'));
    expect(alert).toHaveBeenCalledWith('Retirer ce membre du groupe ?', undefined, expect.any(Array));
    expect(profileFormService.submit).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; style: string; onPress?: () => void }[];
    expect(buttons[1]).toMatchObject({ text: 'Retirer du groupe', style: 'destructive' });
    await act(async () => buttons[1].onPress?.());
    expect(profileFormService.submit).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it('une action servie au centre y est, même sous un titre à gauche (décision web 2027-01-01-supprimer-avis-centre)', async () => {
    const actions: FormAction[] = [{ type: 'link', key: 'left', label: 'Gauche' }, { type: 'link', key: 'remove', label: 'Supprimer', centered: true }];
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...definition(actions), title_align: 'start' }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );

    expect(StyleSheet.flatten(screen.getByTestId('form-action-left-line').props.style).justifyContent).toBe('flex-start');
    expect(StyleSheet.flatten(screen.getByTestId('form-action-remove-line').props.style).justifyContent).toBe('center');
  });

  it('un appel ou un e-mail s’ouvre dans l’application du téléphone, pas dans le navigateur (décision 2026-12-05-membre-formulaire-servi)', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show([
      { type: 'link', key: 'phone', label: '+23 ••• 03', prefix: 'Téléphone', url: 'tel:+237600000003' },
      { type: 'link', key: 'email', label: 'd•••@example.test', prefix: 'E-mail', url: 'mailto:d@example.test' },
    ]);

    await fireEvent.press(screen.getByTestId('form-action-phone'));
    await fireEvent.press(screen.getByTestId('form-action-email'));
    expect(open).toHaveBeenCalledWith('tel:+237600000003');
    expect(open).toHaveBeenCalledWith('mailto:d@example.test');
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('une personne en tête : son nom, ses initiales sans photo, bordée de vert en ligne (décision 2026-12-05-membre-formulaire-servi)', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={{ ...definition([]), avatar: { name: 'Paul Etoa', initials: 'PE', photo: null, online: true } }} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('form-avatar-name')).toHaveTextContent('Paul Etoa');
    expect(screen.getByTestId('avatar-initials')).toHaveTextContent('PE');
    // Sans sous-titre servi, aucune ligne sous le nom.
    expect(screen.queryByTestId('form-avatar-subtitle')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('form-avatar-photo').props.style)).toMatchObject({ borderColor: '#2E9D5B' });
  });

  it('la ligne servie sous le nom : « Membre depuis décembre 2026 » (décision 2026-12-05-avatar-sous-titre)', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm
          definition={{ ...definition([]), avatar: { name: 'Paul Etoa', initials: 'PE', photo: null, online: false, subtitle: 'Membre depuis décembre 2026' } }}
          onSubmit={jest.fn()}
        />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('form-avatar-subtitle')).toHaveTextContent('Membre depuis décembre 2026');
  });

  it('dans l’ordre servi, après le bouton d’envoi et les liens', async () => {
    await show([resend, more]);

    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('form-submit')).toBeLessThan(tree.indexOf('form-link-test.other'));
    expect(tree.indexOf('form-link-test.other')).toBeLessThan(tree.indexOf('form-action-resend'));
    expect(tree.indexOf('form-action-resend')).toBeLessThan(tree.indexOf('form-action-more'));
  });

  it('un lien avec envoi : la route servie avec son corps, `stay` : le message dans le bandeau', async () => {
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'none' });
    await show([resend]);

    expect(screen.getByText("Vous ne l'avez pas reçu ?")).toBeTruthy();
    expect(screen.getByTestId('form-action-resend')).toHaveTextContent('Envoyer un nouveau code');
    await fireEvent.press(screen.getByTestId('form-action-resend'));

    expect(profileFormService.submit).toHaveBeenCalledWith(
      { method: 'POST', endpoint: '/v1/auth/codes/resend', success: { action: 'stay', message: SENT } },
      { challenge: 'abc' },
    );
    await waitFor(() => expect(currentToast()).toMatchObject({ message: SENT, tone: 'success' }));
  });

  it('un envoi refusé : le message de l’API dans le bandeau, en rouge', async () => {
    jest.mocked(profileFormService.submit).mockRejectedValue(new ApiError(422, 'trop tôt', { code: ['Attendez une minute.'] }));
    await show([resend]);

    await fireEvent.press(screen.getByTestId('form-action-resend'));

    await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Attendez une minute.', tone: 'danger' }));
  });

  it('une réponse défi : la page du code, puis la suite une fois le code validé ; rien si elle est fermée avant', async () => {
    const challenge = { challenge: 'c1', channel: 'email' as const, destination: 'a•••@example.com' };
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'challenge', challenge });
    jest.mocked(verifyByCode).mockResolvedValueOnce(null).mockResolvedValueOnce({ kind: 'none' } as never);
    await show([action('verify', { action: 'stay', message: 'Vérifié.' })]);

    await fireEvent.press(screen.getByTestId('form-action-verify'));
    await waitFor(() => expect(verifyByCode).toHaveBeenCalledWith(challenge));
    expect(currentToast()).toBeNull();

    await fireEvent.press(screen.getByTestId('form-action-verify'));
    await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Vérifié.' }));
    expect(verifyByCode).toHaveBeenCalledTimes(2);
  });

  it('`reload` : le message, puis le formulaire rechargé ; `back` et `profile` : les suites de l’écran (contexte), sinon le routeur', async () => {
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'none' });
    const onReloadForm = jest.fn();
    const back = jest.fn();
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <SuccessHandlersContext.Provider value={{ back }}>
          <DynamicForm
            definition={definition([action('again', { action: 'reload', message: 'À jour.' }), action('done', { action: 'back', message: 'Fait.' }), action('home', { action: 'profile', message: 'Accueil.' })])}
            onSubmit={jest.fn()}
            onReloadForm={onReloadForm}
          />
        </SuccessHandlersContext.Provider>
      </I18nContext.Provider>,
    );

    await fireEvent.press(screen.getByTestId('form-action-again'));
    await waitFor(() => expect(onReloadForm).toHaveBeenCalledTimes(1));
    expect(currentToast()).toMatchObject({ message: 'À jour.' });

    await fireEvent.press(screen.getByTestId('form-action-done'));
    await waitFor(() => expect(back).toHaveBeenCalledWith('Fait.'));
    expect(router.back).not.toHaveBeenCalled();

    // Sans suite fournie par l'écran : retour au profil, avec le message.
    await fireEvent.press(screen.getByTestId('form-action-home'));
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/profile'));
  });

  it('`reload` dans un `FormLoader` : la définition redemandée, mêmes paramètres, et le formulaire à jour', async () => {
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'none' });
    const reload = action('again', { action: 'reload', message: 'À jour.' });
    mockGetForm.mockResolvedValueOnce(definition([reload], 'Version 1')).mockResolvedValueOnce(definition([reload], 'Version 2'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <FormLoader name="test.form" params={{ challenge: 'abc' }} onSubmit={jest.fn()} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Version 1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('form-action-again'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(await screen.findByText('Version 2')).toBeTruthy();
    expect(mockGetForm).toHaveBeenCalledTimes(2);
    expect(mockGetForm).toHaveBeenLastCalledWith('test.form', undefined, { challenge: 'abc' });
  });

  it('une action `form` : rendue à l’écran (`onOpenForm`) ; sans écran, la page du formulaire avec ses paramètres', async () => {
    const onOpenForm = jest.fn();
    await show([forgot], { onOpenForm });

    await fireEvent.press(screen.getByTestId('form-action-forgot-password'));
    expect(onOpenForm).toHaveBeenCalledWith({ name: 'auth.session.new-password', params: { challenge: 'abc', reset: 1 } }, expect.any(Object));
    expect(profileFormService.submit).not.toHaveBeenCalled();

    await show([forgot]);
    await fireEvent.press(screen.getByTestId('form-action-forgot-password'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'auth.session.new-password', challenge: 'abc', reset: '1' } });
  });

  it('un bouton : bordé, il fait son action (ouvrir un formulaire)', async () => {
    const onOpenForm = jest.fn();
    await show([more], { onOpenForm });

    const button = screen.getByTestId('form-action-more');
    expect(button).toHaveTextContent('Autre moyen');
    expect(button).toHaveStyle({ borderWidth: 1 });
    await fireEvent.changeText(screen.getByTestId('field-code'), '12');
    await fireEvent.press(button);

    // Le formulaire ouvert reçoit aussi ce qui est saisi à cet instant.
    expect(onOpenForm).toHaveBeenCalledWith(forgot.form, expect.objectContaining({ code: '12' }));
  });

  it('les liens alignés comme le titre servi : au centre, ou à gauche (décision 2026-11-29-code-retour-et-alignement)', async () => {
    const shown = await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={definition([resend], 'Code', 'center')} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('form-action-resend-line').props.style).justifyContent).toBe('center');

    await shown.rerender(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={definition([resend], 'Code', 'start')} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('form-action-resend-line').props.style).justifyContent).toBe('flex-start');
  });

  it('un lien vers une page web l\'ouvre dans le navigateur de l\'app (décision 2026-11-29-consentements)', async () => {
    const terms: FormAction = { type: 'link', key: 'terms', label: "Conditions d'utilisation", url: 'https://yamo.test/legal/terms?lang=fr' };
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={definition([terms])} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    await act(async () => fireEvent.press(screen.getByTestId('form-action-terms')));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://yamo.test/legal/terms?lang=fr');
  });

  it('les actions, plus serrées que les champs (décision 2026-11-30-liens-resserres)', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <DynamicForm definition={definition([resend, forgot])} onSubmit={jest.fn()} />
      </I18nContext.Provider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('form-actions').props.style).gap).toBe(4);
  });

  it('une action `spaced` se détache de la précédente ; les autres non (décision 2026-11-30-action-espacee)', async () => {
    await show([resend, { ...more, spaced: true }]);

    expect(StyleSheet.flatten(screen.getByTestId('form-action-more-item').props.style)).toMatchObject({ marginTop: 16 });
    expect(StyleSheet.flatten(screen.getByTestId('form-action-resend-item').props.style)?.marginTop).toBeUndefined();
  });

  it('sans actions : rien', async () => {
    await show(undefined);
    expect(screen.queryAllByTestId(/^form-action-/)).toHaveLength(0);
  });
});
