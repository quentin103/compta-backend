import type { TokenPair } from '@nestjs/authentication';
import {
  REFRESH_REPLAY_WINDOW_MS,
  RefreshReplayCache,
} from './refresh-replay.cache.js';

const pair = (n: number): TokenPair => ({
  accessToken: `a${n}`,
  refreshToken: `r${n}`,
  expiresIn: 900,
});

describe('RefreshReplayCache', () => {
  let cache: RefreshReplayCache;
  let time: number;

  beforeEach(() => {
    cache = new RefreshReplayCache();
    time = 1_000_000;
    cache.now = () => time;
  });

  it('redonne la même paire pour le même jeton pendant la fenêtre, sans nouvel échange', async () => {
    const exchange = vi
      .fn()
      .mockResolvedValueOnce(pair(1))
      .mockResolvedValueOnce(pair(2));

    const first = await cache.run('ancien', exchange);
    time += REFRESH_REPLAY_WINDOW_MS - 1;
    const replay = await cache.run('ancien', exchange);

    expect(replay).toEqual(first);
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  it('refait l’échange une fois la fenêtre passée', async () => {
    const exchange = vi
      .fn()
      .mockResolvedValueOnce(pair(1))
      .mockRejectedValueOnce(new Error('reused'));

    await cache.run('ancien', exchange);
    time += REFRESH_REPLAY_WINDOW_MS;

    await expect(cache.run('ancien', exchange)).rejects.toThrow('reused');
    expect(exchange).toHaveBeenCalledTimes(2);
  });

  it('partage un seul échange entre deux demandes simultanées', async () => {
    const exchange = vi.fn().mockResolvedValue(pair(1));

    const [a, b] = await Promise.all([
      cache.run('ancien', exchange),
      cache.run('ancien', exchange),
    ]);

    expect(a).toEqual(b);
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  it('ne rejoue pas un échec, et ne mélange pas les jetons', async () => {
    const exchange = vi
      .fn()
      .mockRejectedValueOnce(new Error('invalid'))
      .mockResolvedValueOnce(pair(1));

    await expect(cache.run('a', exchange)).rejects.toThrow('invalid');
    await expect(cache.run('a', exchange)).resolves.toEqual(pair(1));
    const other = vi.fn().mockResolvedValue(pair(2));
    await expect(cache.run('b', other)).resolves.toEqual(pair(2));
  });
});
