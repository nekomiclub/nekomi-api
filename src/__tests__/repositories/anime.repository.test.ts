import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('~/services/mongo-db.service.js', async () => {
  const { createMongoServiceMock } = await import('../_helpers/mongo.js');
  return createMongoServiceMock();
});

// Imports after mocks
import { clearDb, getDb, stopMongo } from '~/__tests__/_helpers/mongo.js';
import conf from '~/conf.js';
import { ANIME_GENRE_ENUM, ANIME_RATING_ENUM, ANIME_SEASON_ENUM, ANIME_STATUS_ENUM, ANIME_TYPE_ENUM } from '~/data/AnimePrimitives.js';
import { AnimeRepositoryClass } from '~/repositories/anime.repository.js';
import AnimeEntity, { AnimeValidators, ICreateAnimeEntityPayload } from '~/repositories/domain/anime.schema.js';
import createId from '~/utils/create-id.js';
import { getUTC } from '~/utils/utils.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const entities = () => getDb().collection('animes');

const id = 'anime-1';

const makeEntity = (overrides: Partial<AnimeEntity> = {}) => ({
  id,
  mal_id: null,
  imdb_id: null,

  slug: 'draft',
  hikka_slug: null,

  posters: [{
    small: conf.variables.default_anime_poster_url,
    medium: conf.variables.default_anime_poster_url,
    original: conf.variables.default_anime_poster_url,
    authorId: conf.variables.INTERNAL_ID,
    pull_hash: `default-${createId()}`,
    is_hero: true,
  }],
  hero_poster_author: conf.variables.INTERNAL_ID,

  year: null,
  episodes_total: null,
  episodes_released: null,

  title_en: null,
  title_ja: null,
  title_ua: null,
  title_synonims: [],

  synopsis_en: null,
  synopsis_ua: null,

  score: 0,
  scored_by: 0,

  relations: [],
  studios: [],
  screenshots: [],
  schedule: [],
  episodes_meta: [],
  ashdi_url: null,

  player: {
    dubbed: [],
    subbed: []
  },

  genres: [],
  rating: null,
  status: null,
  season: null,
  type: null,
  content_season: null,

  updated_at: getUTC().ISO,
  created_at: getUTC().ISO,
  about_synced_at: null,
  episodes_synced_at: null,
  ...overrides
}) satisfies AnimeEntity;

const makeInput = (overrides: Partial<ICreateAnimeEntityPayload> = {}) => ({
  // ...overrides
}) satisfies ICreateAnimeEntityPayload;

beforeEach(clearDb);
afterAll(stopMongo);

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('AnimeRepository', () => {
  /**
   * This test suites cover only AnimeRepository features (like insertOne, setMalId)
   * Test suites for CRUD operations (like find or delete) are described inside UnifiedRepository
   * 
   * @see unified.repositories.test.ts
   */



  describe('insertOne', () => {
    it('should store new document', async () => {
      const repo = new AnimeRepositoryClass();
      const result = await repo.insertOne({});

      // Title should be draft
      expect(result.title_en).toMatch(/Draft\s.{6}/);
      expect(result.slug).toMatch(/draft-.{6}/);

      expect(result.posters[0]).toMatchObject({
        small: conf.variables.default_anime_poster_url,
        medium: conf.variables.default_anime_poster_url,
        original: conf.variables.default_anime_poster_url,
        authorId: conf.variables.INTERNAL_ID,
        is_hero: true,
      });

      // Ensure that search updated
      expect(repo.__args.updateSearch).toBeTruthy();
    });
  });



  describe('setSlug', () => {
    it('should set slug', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      await repo.setSlug('unique-slug');

      expect(repo.document.slug).toBe('unique-slug');
    });



    it('should modify slug if it is occupied', async () => {
      await entities().insertOne(makeEntity({ slug: 'unique-slug' }));

      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      await repo.setSlug('unique-slug');

      expect(repo.document.slug).toMatch(/unique-slug-.{6}/);
    });
  });



  describe('setTitle', () => {
    it('should set title and synonyms', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      await repo.setTitle({ en: 'new en title', ja: 'ja       ', ua: 'ua', synonyms: ['      s1      hello   ', 's2'] });

      expect(repo.document.title_en).toBe('new en title');
      expect(repo.document.title_ja).toBe('ja');
      expect(repo.document.title_ua).toBe('ua');

      expect(repo.document.title_synonims[0]).toBe('s1 hello'); // Should trim
      expect(repo.document.title_synonims.length).toBe(2);
    });



    it('should rename draft slug on any title update', async () => {
      await entities().insertOne(makeEntity({ id, slug: 'draft-43hf2d' }));

      const repo = new AnimeRepositoryClass();

      await repo.init({ id });

      await repo.setTitle({ ua: 'супер адмін' });
      expect(repo.document.slug).toBe('super-admin');
    });



    it('should change slug on en title change', async () => {
      await entities().insertOne(makeEntity({ id, slug: 'some-valid-slug' }));

      const repo = new AnimeRepositoryClass();

      await repo.init({ id });

      await repo.setTitle({ en: 'new en title' });
      expect(repo.document.slug).toBe('new-en-title');
    });



    it('should propagate search update flag', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));
      await repo.setTitle({ ja: 'any ja title' });

      expect(repo.__args.updateSearch).toBeTruthy();
    });
  });



  describe('uploadPoster', () => {
    it('NOT COVERED', () => expect(true).toBeTruthy());
  });



  describe('removePoster', () => {
    it('NOT COVERED', () => expect(true).toBeTruthy());
  });



  describe('uploadScreenshot', () => {
    it('NOT COVERED', () => expect(true).toBeTruthy());
  });



  describe('removeScreenshot', () => {
    it('NOT COVERED', () => expect(true).toBeTruthy());
  });



  describe('setMalId', () => {
    it('should set imdb id', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setMalId(0);
      expect(repo.document.mal_id).toBe(0);

      repo.setMalId(null);
      expect(repo.document.mal_id).toBe(null);

      // Assert empty string to null
      repo.setMalId(-1);
      expect(repo.document.mal_id).toBeNull();
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setMalId(12.2)).toThrow(ZodError); // Should be int
    });
  });



  describe('setIMDBId', () => {
    it('should set imdb id', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setIMDBId('slug');
      expect(repo.document.imdb_id).toBe('slug');

      repo.setIMDBId(null);
      expect(repo.document.imdb_id).toBe(null);

      // Assert empty string to null
      repo.setIMDBId('');
      expect(repo.document.imdb_id).toBeNull();
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setIMDBId(
        // @ts-ignore
        1212
      )).toThrow(ZodError);
    });
  });



  describe('setHikkaSlug', () => {
    it('should set hikka slug', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setHikkaSlug('slug');
      expect(repo.document.hikka_slug).toBe('slug');

      repo.setHikkaSlug(null);
      expect(repo.document.hikka_slug).toBe(null);

      // Assert empty string to null
      repo.setHikkaSlug('');
      expect(repo.document.hikka_slug).toBeNull();
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setHikkaSlug(
        // @ts-ignore
        1212
      )).toThrow(ZodError);
    });
  });



  describe('setSynopsis', () => {
    it('should set synopsis', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setSynopsis({ en: 'text     ' });
      expect(repo.document.synopsis_en).toBe('text'); // Should trim string

      repo.setSynopsis({ ua: '     hello       world     ' });
      expect(repo.document.synopsis_ua).toBe('hello world'); // Should trim string

      repo.setSynopsis({ en: null });
      expect(repo.document.synopsis_en).toBeNull();

      // Should assert to null if empty
      repo.setSynopsis({ en: '' });
      expect(repo.document.synopsis_en).toBeNull();
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setSynopsis({
        // @ts-ignore
        en: 11212
      })).toThrow(ZodError);

      expect(() => repo.setSynopsis({ en: 'X'.repeat(AnimeValidators.limits.MAX_SYNOPSIS_LENGTH + 1) })).toThrow(ZodError);
    });
  });



  describe('setHeroPoster', () => {
    it('should set hero poster', async () => {
      const pull_hash = 'hash';

      await entities().insertOne(makeEntity({
        id,
        posters: [{
          is_hero: false,
          medium: conf.variables.default_avatar_url,
          original: conf.variables.default_avatar_url,
          small: conf.variables.default_avatar_url,
          pull_hash,
        }]
      }));

      const repo = new AnimeRepositoryClass();

      await repo.init({ id });

      repo.setHeroPoster(pull_hash, true);

      expect(repo.document.posters[0].is_hero).toBeTruthy();
    });



    it('should throw error if poster node is not found', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setHeroPoster('missed', true)).toThrow(expect.objectContaining({ code: 'sys:not_found' }));
    });
  });



  describe('setContentSeason', () => {
    it('should set content season', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setContentSeason(2.1);

      expect(repo.document.content_season).toBe(2.1);
    });
  });



  describe('setYear', () => {
    it('should set year', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setYear(2019);
      expect(repo.document.year).toBe(2019);

      repo.setYear(null);
      expect(repo.document.year).toBe(null);
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setYear(-1440)).toThrow(ZodError);
      expect(() => repo.setYear(2019.5)).toThrow(ZodError);
    });
  });



  describe('setEpisodesTotal', () => {
    it('should set episodes total', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setEpisodesTotal(12);
      expect(repo.document.episodes_total).toBe(12);

      repo.setEpisodesTotal(null);
      expect(repo.document.episodes_total).toBeNull();

      // Should assert negative values to null
      repo.setEpisodesTotal(-2);
      expect(repo.document.episodes_total).toBeNull();
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setEpisodesTotal(12.5)).toThrow(ZodError); // Should be int
    });
  });



  describe('setEpisodesReleased', () => {
    it('should set episodes released', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setEpisodesReleased(12);
      expect(repo.document.episodes_released).toBe(12);

      repo.setEpisodesReleased(null);
      expect(repo.document.episodes_released).toBeNull();

      // Should assert negative values to null
      repo.setEpisodesReleased(-2);
      expect(repo.document.episodes_released).toBeNull();
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setEpisodesReleased(12.5)).toThrow(ZodError); // Should be int
    });
  });



  describe('setScore', () => {
    it('should set score & scoredBy', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setScore({
        score: 8.52,
        scoredBy: 300
      });

      expect(repo.document.score).toBe(8.52);
      expect(repo.document.scored_by).toBe(300);
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setScore({ score: 12 })).toThrow(ZodError); // Cannot be above limit
      expect(() => repo.setScore({ score: -1 })).toThrow(ZodError); // Cannot be negative
      expect(() => repo.setScore({ scoredBy: -1 })).toThrow(ZodError); // Cannot be negative
    });
  });



  describe('setRelations', () => {
    it('should set unique relations', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setRelations([
        {
          mal_id: 1,
          relation: 'relation',
          type: 'type'
        },
        {
          mal_id: 1,
          relation: 'relation',
          type: 'type'
        },
        {
          mal_id: 2,
          relation: 'relation',
          type: 'type'
        }
      ]);

      expect(repo.document.relations.length).toBe(2); // Specified 3 relations, but unique are only 2
    });
  });



  describe('setStudios', () => {
    it('should set unique studios', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setStudios([
        {
          mal_id: 1,
          name: 'nmame'
        },
        {
          mal_id: 1,
          name: 'nmame'
        },
        {
          mal_id: 2,
          name: 'nmame'
        }
      ]);

      expect(repo.document.studios.length).toBe(2); // Specified 3 studios, but unique are only 2
    });
  });



  describe('setSchedule', () => {
    it('should set schedule', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setSchedule([
        {
          episode: 1,
          airing_at: getUTC().ISO
        },
        {
          episode: 1,
          airing_at: getUTC().ISO
        },
        {
          episode: 2,
          airing_at: getUTC().ISO
        }
      ]);

      expect(repo.document.schedule.length).toBe(2); // Specified 3 schedule items, but unique are only 2
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setSchedule([
        {
          episode: 1,
          airing_at: 'not iso date'
        }
      ])).toThrow(ZodError);
    });
  });



  describe('setGenres', () => {
    it('should set unique genres', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setGenres([ANIME_GENRE_ENUM.enum.ACTION, ANIME_GENRE_ENUM.enum.ADVENTURE, ANIME_GENRE_ENUM.enum.ADVENTURE]);

      expect(repo.document.genres.length).toBe(2); // Specified 3 genres, but unique are only 2
    });
  });



  describe('setIsDMCARestricted', () => {
    it('should set is dmca restricted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setIsDMCARestricted(true);
      expect(repo.document.is_DMCA_restricted).toBe(true);
    });
  });



  describe('setEpisodesMeta', () => {
    it('should set unique episodes meta', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setEpisodesMeta([
        {
          title: 'title',
          aired: 'yet',
          episode: 1,
          filler: false,
          recap: false,
          score: 4
        },
        {
          title: 'title',
          aired: 'yet',
          episode: 2,
          filler: false,
          recap: false,
          score: 4
        },
        {
          title: 'title',
          aired: 'yet',
          episode: 2,
          filler: false,
          recap: false,
          score: 4
        },
      ]);

      expect(repo.document.episodes_meta.length).toBe(2); // Specified 3 episodes meta, but unique are only 2
    });
  });



  describe('setSyncedAt', () => {
    it('should set synced at', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setSyncedAt(getUTC(1440040).ISO, 'about_synced_at');
      expect(repo.document.about_synced_at).toBe(getUTC(1440040).ISO);

      repo.setSyncedAt(getUTC(1212020).ISO, 'episodes_synced_at');
      expect(repo.document.episodes_synced_at).toBe(getUTC(1212020).ISO);

      repo.setSyncedAt(null, 'about_synced_at');
      expect(repo.document.about_synced_at).toBe(null);

      repo.setSyncedAt(null, 'episodes_synced_at');
      expect(repo.document.episodes_synced_at).toBe(null);
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      expect(() => repo.setSyncedAt('not iso date', 'about_synced_at')).toThrow(ZodError);
    });
  });



  describe('setRating', () => {
    it('should set rating', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setRating(ANIME_RATING_ENUM.enum.RPLUS);
      expect(repo.document.rating).toBe(ANIME_RATING_ENUM.enum.RPLUS);

      repo.setRating(null);
      expect(repo.document.rating).toBe(null);
    });
  });



  describe('setStatus', () => {
    it('should set rating', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setStatus(ANIME_STATUS_ENUM.enum.FINISHED);
      expect(repo.document.status).toBe(ANIME_STATUS_ENUM.enum.FINISHED);

      repo.setStatus(null);
      expect(repo.document.status).toBe(null);
    });
  });



  describe('setSeason', () => {
    it('should set rating', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setSeason(ANIME_SEASON_ENUM.enum.FALL);
      expect(repo.document.season).toBe(ANIME_SEASON_ENUM.enum.FALL);

      repo.setSeason(null);
      expect(repo.document.season).toBe(null);
    });
  });



  describe('setType', () => {
    it('should set type', async () => {
      const repo = new AnimeRepositoryClass();

      await repo.insertOne(makeInput({}));

      repo.setType(ANIME_TYPE_ENUM.enum.OVA);
      expect(repo.document.type).toBe(ANIME_TYPE_ENUM.enum.OVA);

      repo.setType(null);
      expect(repo.document.type).toBe(null);
    });
  });
});