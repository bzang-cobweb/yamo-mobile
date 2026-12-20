import { flushSeen, SEEN_DELAY, SEEN_FLUSH_DELAY, SeenTracker } from '../SeenTracker';

const mockPost = jest.fn().mockResolvedValue(undefined);
jest.mock('@/shared/api/ApiClient', () => ({ apiClient: { post: (...args: unknown[]) => mockPost(...args) } }));

const TARGET = { endpoint: '/v1/offers/views', zone: 'region' };

// Décision web 2026-12-20-vues-reelles : une carte compte une vue quand elle reste une seconde à l'écran.
describe('SeenTracker', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPost.mockClear();
  });
  afterEach(() => {
    flushSeen();
    jest.useRealTimers();
  });

  it('une carte restée une seconde à l’écran part avec les autres, par lot', () => {
    const tracker = new SeenTracker(TARGET);
    tracker.setVisible(['1', '2']);
    jest.advanceTimersByTime(SEEN_DELAY);
    expect(mockPost).not.toHaveBeenCalled();
    jest.advanceTimersByTime(SEEN_FLUSH_DELAY);

    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/v1/offers/views', { zone: 'region', ids: [1, 2] });
  });

  it('une carte qui passe moins d’une seconde ne compte pas', () => {
    const tracker = new SeenTracker(TARGET);
    tracker.setVisible(['1', '2']);
    jest.advanceTimersByTime(SEEN_DELAY / 2);
    tracker.setVisible(['2']);
    jest.advanceTimersByTime(SEEN_DELAY + SEEN_FLUSH_DELAY);

    expect(mockPost).toHaveBeenCalledWith('/v1/offers/views', { zone: 'region', ids: [2] });
  });

  it('une seule fois par affichage : revenir sur une carte ne recompte pas', () => {
    const tracker = new SeenTracker(TARGET);
    tracker.setVisible(['1']);
    jest.advanceTimersByTime(SEEN_DELAY);
    tracker.setVisible([]);
    tracker.setVisible(['1']);
    jest.advanceTimersByTime(SEEN_DELAY + SEEN_FLUSH_DELAY);

    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/v1/offers/views', { zone: 'region', ids: [1] });
    // Un nouvel affichage (un nouveau suivi) recompte.
    new SeenTracker(TARGET).setVisible(['1']);
    jest.advanceTimersByTime(SEEN_DELAY + SEEN_FLUSH_DELAY);
    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it('l’écran parti avant une seconde : rien', () => {
    const tracker = new SeenTracker(TARGET);
    tracker.setVisible(['1']);
    tracker.dispose();
    jest.advanceTimersByTime(SEEN_DELAY + SEEN_FLUSH_DELAY);

    expect(mockPost).not.toHaveBeenCalled();
  });

  it('au plus 50 cartes par envoi', () => {
    const tracker = new SeenTracker(TARGET);
    tracker.setVisible(Array.from({ length: 60 }, (_, index) => String(index + 1)));
    jest.advanceTimersByTime(SEEN_DELAY + SEEN_FLUSH_DELAY);

    expect(mockPost).toHaveBeenCalledTimes(2);
    expect(mockPost.mock.calls[0][1].ids).toHaveLength(50);
    expect(mockPost.mock.calls[1][1].ids).toHaveLength(10);
  });
});
