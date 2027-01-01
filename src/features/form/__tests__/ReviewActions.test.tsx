import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Text, TextInput } from 'react-native';

import { SuccessHandlersContext } from '@/features/auth/utils/after-success';
import { BottomSheet, SheetLayer } from '@/shared/components/BottomSheet';
import { FixedFooterLayout } from '@/shared/components/FixedFooterLayout';
import { useSheetStack } from '@/shared/components/SheetStack';
import { currentToast, hideToast, ToastHost } from '@/shared/components/Toast';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { resetServedSheets, servedSheets } from '@/shared/navigation/served';

import { DynamicForm } from '../components/DynamicForm';
import { FormActions } from '../components/FormActions';
import { FormReview } from '../components/FormReview';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('../components/FormSheet', () => {
  const { Text: T } = jest.requireActual('react-native');

  return {
    FormSheet: ({ link, onDone, onClose }: { link: string | null; onDone: (message: string) => void; onClose: () => void }) =>
      link === null ? null : (
        <>
          <T testID="form">{link}</T>
          <T testID="send" onPress={() => onDone('Signalement envoyé.')} />
          <T testID="leave" onPress={onClose} />
        </>
      ),
  };
});

const FLAG = { ios: 'flag', android: 'flag' };
const REPORT = { label: "Signaler l'avis", form: { form: 'offer.review.report', record: 'offer_review.7' }, opens_in: 'sheet', icon: FLAG };
const SEE = { ...REPORT, label: 'Voir mon signalement' };
const OPEN = { label: 'Ouvrir la discussion', link: '/conversations/abc', opens_in: 'page' };
const EDIT = { label: 'Modifier ma réponse', form: { form: 'offer.review.reply', record: '9' }, opens_in: 'sheet', icon: { ios: 'pencil', android: 'edit' } };

describe('les icônes d’un avis lu (signaler un avis, contrat web 2027-01-01-signaler-un-avis)', () => {
  const client = new QueryClient();
  const onClose = jest.fn();

  const show = (review: Parameters<typeof FormReview>[0]['review'], inPanel = true) =>
    render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          {inPanel ? (
            <BottomSheet visible title="Avis" onClose={onClose} overlay={<ToastHost announce={false} />}>
              <FormReview review={review} />
              <TextInput testID="reply" />
            </BottomSheet>
          ) : (
            <FormReview review={review} />
          )}
          <Text>dessous</Text>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

  beforeEach(async () => {
    jest.clearAllMocks();
    await act(async () => {
      hideToast();
      resetServedSheets();
    });
  });

  it('sans action servie, aucune icône', async () => {
    await show({ rating: 2, text: 'Bruyant.' });

    expect(screen.queryByTestId('form-review-action')).toBeNull();
    expect(screen.queryByTestId('form-review-reply-action')).toBeNull();
  });

  it("Le drapeau pose son formulaire par-dessus le panneau de l'avis ; envoyé, l'avis se relit et la réponse commencée reste", async () => {
    const reread = jest.spyOn(client, 'invalidateQueries');
    await show({ rating: 2, text: 'Bruyant.', action: REPORT });
    await fireEvent.changeText(screen.getByTestId('reply'), 'Les travaux');
    await fireEvent.press(screen.getByTestId('form-review-action'));

    expect(screen.getByTestId('form')).toHaveTextContent('/forms/offer.review.report?record=offer_review.7');
    expect(servedSheets()).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('send'));
    expect(screen.queryByTestId('form')).toBeNull();
    expect(currentToast()).toMatchObject({ message: 'Signalement envoyé.' });
    expect(reread).toHaveBeenCalledWith({ queryKey: ['form'] });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('reply')).toBeTruthy();
  });

  it('fermé sans envoyer : le panneau de l’avis reste, rien ne se relit', async () => {
    const reread = jest.spyOn(client, 'invalidateQueries');
    await show({ rating: 2, action: REPORT });
    await fireEvent.press(screen.getByTestId('form-review-action'));
    await fireEvent.press(screen.getByTestId('leave'));

    expect(screen.queryByTestId('form')).toBeNull();
    expect(reread).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('« Voir mon signalement » se pose par-dessus, l’avis reste dessous (décision web 2027-01-01-mon-signalement-en-panneau)', async () => {
    await show({ rating: 2, reply: { title: 'Réponse', text: 'Non.', action: SEE } });
    await fireEvent.press(screen.getByTestId('form-review-reply-action'));

    expect(screen.getByTestId('form')).toHaveTextContent('/forms/offer.review.report?record=offer_review.7');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('« Ouvrir la discussion », le bouton fixe de « Mon signalement », ferme les panneaux et ouvre le fil', async () => {
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <BottomSheet visible title="Mon signalement" onClose={onClose}>
            <DynamicForm definition={{ name: 'offer.review.report', title: null, subtitle: null, fields: [], footer_action: OPEN, submit: { label: '', hidden: true } }} onSubmit={jest.fn()} />
          </BottomSheet>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId('form-submit')).toBeNull();
    await fireEvent.press(screen.getByTestId('form-footer-action'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/conversations/abc');
  });

  it('le crayon, en haut à droite de sa réponse, pose son formulaire par-dessus', async () => {
    await show({ rating: 2, reply: { title: 'hote', text: 'Non.', action: EDIT } });
    await fireEvent.press(screen.getByLabelText('Modifier ma réponse'));

    expect(screen.getByTestId('form')).toHaveTextContent('/forms/offer.review.reply?record=9');
    expect(onClose).not.toHaveBeenCalled();
  });

  it("hors d'un panneau, le formulaire s'ouvre dans celui de la racine", async () => {
    await show({ rating: 2, action: REPORT }, false);
    await fireEvent.press(screen.getByTestId('form-review-action'));

    expect(servedSheets()).toMatchObject([{ target: { kind: 'form', form: 'offer.review.report', record: 'offer_review.7' } }]);
  });

  it('« Répondre » est le bouton fixe du panneau ; il pose le formulaire de la réponse par-dessus (décision web 2027-01-01-repondre-dans-son-panneau)', async () => {
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <BottomSheet visible title="Avis" onClose={onClose}>
            <FixedFooterLayout>
              <FormReview review={{ rating: 2, text: 'Bruyant.', answer: { label: 'Répondre', form: { form: 'offer.review.reply', record: '9' }, opens_in: 'sheet' } }} />
            </FixedFooterLayout>
          </BottomSheet>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    expect(within(screen.getByTestId('fixed-footer')).getByText('Répondre')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('form-review-answer'));
    expect(screen.getByTestId('form')).toHaveTextContent('/forms/offer.review.reply?record=9');
    expect(onClose).not.toHaveBeenCalled();
  });

  it("le retour d'Android ferme le formulaire, puis le panneau", async () => {
    await show({ rating: 2, text: 'Bruyant.', action: REPORT } as unknown as Parameters<typeof FormReview>[0]['review']);
    await fireEvent.press(screen.getByLabelText("Signaler l'avis"));
    expect(screen.getByTestId('form')).toBeTruthy();

    await fireEvent(screen.getByTestId('reply'), 'requestClose');
    expect(screen.queryByTestId('form')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('reply'), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('« Supprimer » sous son avis (décision web 2027-01-01-supprimer-avis-formulaire)', () => {
  it('ouvre son formulaire par-dessus le panneau ; envoyé, les deux se ferment et l’écran dessous se relit ; fermé, l’avis reste', async () => {
    const back = jest.fn();
    const action = { type: 'link' as const, key: 'delete-review', label: 'Supprimer', centered: true, destructive: true, form: { name: 'offer.review.delete', params: { record: '9' }, opens_in: 'sheet' } };
    await render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nContext.Provider value={TEST_I18N}>
          <BottomSheet visible title="Modifier votre avis" onClose={jest.fn()} overlay={<ToastHost announce={false} />}>
            <SuccessHandlersContext.Provider value={{ back }}>
              <FormActions actions={[action]} onOpenForm={jest.fn()} />
            </SuccessHandlersContext.Provider>
          </BottomSheet>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    await fireEvent.press(screen.getByTestId('form-action-delete-review'));
    expect(screen.getByTestId('form')).toHaveTextContent('/forms/offer.review.delete?record=9');
    await fireEvent.press(screen.getByTestId('leave'));
    expect(screen.queryByTestId('form')).toBeNull();
    expect(back).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('form-action-delete-review'));
    await fireEvent.press(screen.getByTestId('send'));
    expect(currentToast()?.message).toBe('Signalement envoyé.');
    expect(back).toHaveBeenCalledWith('');
  });

  it('depuis un formulaire déjà posé sur un panneau, se pose sur lui ; le retour d’Android ferme l’un, puis l’autre', async () => {
    const close = { panel: jest.fn(), reply: jest.fn() };
    const action = { type: 'link' as const, key: 'delete-reply', label: 'Supprimer', form: { name: 'offer.review.reply.delete', params: { record: '9' }, opens_in: 'sheet' } };
    function Opener() {
      const stack = useSheetStack();

      return (
        <Text
          testID="open-reply"
          onPress={() =>
            stack?.cover(
              <SheetLayer title="Votre réponse" onClose={close.reply} testID="reply-sheet">
                <FormActions actions={[action]} onOpenForm={jest.fn()} />
              </SheetLayer>,
              close.reply,
            )
          }
        />
      );
    }
    await render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nContext.Provider value={TEST_I18N}>
          <BottomSheet visible title="Avis du client" onClose={close.panel} testID="review-sheet">
            <Opener />
          </BottomSheet>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
    const androidBack = () => fireEvent(screen.getByTestId('review-sheet'), 'requestClose');

    await fireEvent.press(screen.getByTestId('open-reply'));
    await fireEvent.press(screen.getByTestId('form-action-delete-reply'));
    expect(screen.getByTestId('form')).toHaveTextContent('/forms/offer.review.reply.delete?record=9');
    expect(screen.getByTestId('reply-sheet')).toBeTruthy();

    await androidBack();
    expect(screen.queryByTestId('form')).toBeNull();
    expect(screen.getByTestId('reply-sheet')).toBeTruthy();
    expect(close.reply).not.toHaveBeenCalled();
    await androidBack();
    expect(close.reply).toHaveBeenCalledTimes(1);
    expect(close.panel).not.toHaveBeenCalled();
  });
});
