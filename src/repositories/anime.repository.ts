import EventEmitter from 'events';
import { ObjectId } from 'mongodb';
import { transliterate } from 'transliteration';
import z, { ZodType } from 'zod';

import { NekomiUploadService } from '~/api/external/nekomi-upload-service.js';
import conf from '~/conf.js';
import { ANIME_GENRE_ENUM, ANIME_RATING_ENUM, ANIME_SEASON_ENUM, ANIME_STATUS_ENUM, ANIME_TYPE_ENUM } from '~/data/AnimePrimitives.js';
import { NUS_UPLOAD_TYPE } from '~/interfaces/external-api/INekomiUploadService.api.js';
import { zISO } from '~/interfaces/types.js';
import AnimeEntity, { AnimeEpisode, AnimeEpisodeSchema, AnimePosterNode, AnimeRelation, AnimeRelationSchema, AnimeSchedule, AnimeScheduleSchema, AnimeSchema, AnimeScreenshotNode, AnimeStudio, AnimeStudioSchema, AnimeValidators, CreateAnimeSchema, ICreateAnimeEntityPayload } from '~/repositories/domain/anime.schema.js';
import UnifiedRepositoryClass, { UnifiedCollectionClass } from '~/repositories/unified.repository.js';
import { NekoError } from '~/services/exceptions.service.js';
import Logger from '~/services/logger.service.js';
import Mongo from '~/services/mongo-db.service.js';
import createId, { createNanoId } from '~/utils/create-id.js';
import createSlug from '~/utils/create-slug.js';
import { getUTC, joinStrings, trimString } from '~/utils/utils.js';



type RepositoryType = AnimeEntity // Repository object interface



const _schema = AnimeSchema; // General data schema
const _collection = Mongo.collection('animes', _schema); // Mongo collection

export const AnimeRepositoryEvents = new EventEmitter<{
  update_search: [_id: ObjectId];
}>();



export class AnimeCollectionClass extends UnifiedCollectionClass<RepositoryType> {
  readonly RepositoryName = 'AnimeCollection';

  constructor() { super(_collection, _schema); }



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.updated_at = getUTC().ISO;

    await this._save();

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }
}

export class AnimeRepositoryClass extends UnifiedRepositoryClass<RepositoryType> {
  readonly RepositoryName = 'AnimeRepository';
  private args = {
    updateSearch: false
  };



  constructor(
    emit = true
  ) { super(_collection, _schema, emit); }



  get __args() {
    return this.args;
  }




  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.updated_at = getUTC().ISO;

    await this._save();

    // Emit event
    if (this.args.updateSearch) AnimeRepositoryEvents.emit('update_search', this._doc._id);

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }



  /** Insert single anime entity document. Will initialize repository document */
  async insertOne(input: ICreateAnimeEntityPayload) {
    const parsed = CreateAnimeSchema.parse(input);

    const id = createId();
    const title = `Draft ${createNanoId(6)}`;
    const slug = createSlug(title);

    // === Insert document
    const body: AnimeEntity = {
      id,
      mal_id: null,
      imdb_id: null,

      slug,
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

      title_en: title,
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
    };

    await this._insertOne(body);

    Logger.info(`[${this.RepositoryName}]: New document was created. [id=${body.id}]`);

    // Emit event
    this.args.updateSearch = true;

    return body;
  }



  async setSlug(slug: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    slug = z.string().nonempty().max(AnimeValidators.limits.MAX_SLUG_LENGTH).regex(/^[a-z0-9-]+$/).parse(slug);

    // Ensure that slug is unique. If not make it
    const sameSlugDocument = await this.safeFindOne({ slug });
    if (sameSlugDocument && sameSlugDocument.id !== this._doc.id) slug = `${slug}-${createNanoId(6)}`;

    this._doc.slug = slug;
  }



  /** EN title update or if slug is drafted will cause cumulative slug update */
  async setTitle(input: {
    en?: string | null,
    ua?: string | null,
    ja?: string | null,
    synonyms?: string[]
  }) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const _setTitle = (value: string | null, key: keyof Pick<AnimeEntity, 'title_en' | 'title_ja' | 'title_ua'>) => {
      // Assert to null if there are no length
      if (value?.length === 0) value = null;

      if (value?.length) {
        value = trimString(value);

        AnimeValidators.title.parse(value);
      }

      this._doc![key] = value;
    };



    if (input.en !== undefined) _setTitle(input.en, 'title_en');
    if (input.ja !== undefined) _setTitle(input.ja, 'title_ja');
    if (input.ua !== undefined) _setTitle(input.ua, 'title_ua');

    if (input.synonyms?.length) {
      input.synonyms = input.synonyms.map(synonym => trimString(synonym));

      const synonyms = AnimeValidators.synonyms.parse(input.synonyms);

      this._doc.title_synonims = synonyms;
    }

    if (this._doc.slug.match(/^(draft-.{6})|(untitled-.+)$/gi)) {
      // Update slug if it match draft or untitled
      const title = input.en ?? input.ja ?? input.ua ? transliterate(input.ua ?? '') : null;

      if (title) {
        const slug = createSlug(title);

        await this.setSlug(slug);
      }
    } else if (input.en?.length) {
      // Update slug on en title change
      const slug = createSlug(input.en);

      await this.setSlug(slug);
    }

    // Emit event
    this.args.updateSearch = true;
  }



  /** Upload poster image. Will save the document. @todo rework */
  async uploadPoster(buffer: Buffer, args: {
    actorId: string,
    authorId: string,
    _unprocessedAuthorName?: string
  }): Promise<AnimePosterNode> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const { objects } = await NekomiUploadService.uploadFile({
      buffer,
      type: NUS_UPLOAD_TYPE.PHOTO_POSTER_SOURCE,
      uploaderId: args.actorId
    });

    const poster = objects.find(el => el.type === NUS_UPLOAD_TYPE.PHOTO_POSTER_SOURCE);
    const posterM = objects.find(el => el.type === NUS_UPLOAD_TYPE.PHOTO_POSTER_M);
    const posterS = objects.find(el => el.type === NUS_UPLOAD_TYPE.PHOTO_POSTER_S);

    if (!poster || !posterM || !posterS) throw new NekoError('nus:object_not_found', joinStrings(
      !poster && 'Source poster object is not found.',
      !posterM && 'Medium poster object is not found.',
      !posterS && 'Small poster object is not found.',
    ));

    const node: AnimePosterNode = {
      original: poster.url,
      medium: posterM.url,
      small: posterS.url,
      authorId: args.authorId,
      is_hero: false,
      pull_hash: poster.hash,
      _unprocessedAuthorName: args._unprocessedAuthorName
    };

    this._doc.posters.push(node);
    await this._save();

    Logger.info(`[${this.RepositoryName}]: New poster was uploaded. [id=${this._doc.id};actorId=${args.actorId};authorId=${args.authorId}]`);

    return node;
  }



  /** Remove poster. Will save the document. @todo rework */
  async removePoster(hash: string, actorId: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const node = this._doc.posters.find(el => el.pull_hash === hash);
    if (!node) return;

    await NekomiUploadService.deleteFile(NekomiUploadService.getId(node.original), actorId, true);

    this._doc.posters = this._doc.posters.filter(el => el.pull_hash !== hash);
    await this._save();

    Logger.info(`[${this.RepositoryName}]: Poster was removed. [id=${this._doc.id};actorId=${actorId};hash=${hash}]`);
  }



  /** Upload screenshot. Will save the document. @todo rework */
  async uploadScreenshot(buffer: Buffer, actorId: string): Promise<AnimeScreenshotNode> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const { objects } = await NekomiUploadService.uploadFile({
      buffer,
      type: NUS_UPLOAD_TYPE.PHOTO_SCREENSHOT_SOURCE,
      uploaderId: actorId
    });

    const screenshot = objects.find(el => el.type === NUS_UPLOAD_TYPE.PHOTO_SCREENSHOT_SOURCE);
    const screenshotM = objects.find(el => el.type === NUS_UPLOAD_TYPE.PHOTO_SCREENSHOT_M);

    if (!screenshot || !screenshotM) throw new NekoError('nus:object_not_found', joinStrings(
      !screenshot && 'Source screenshot object is not found.',
      !screenshotM && 'Medium screenshot object is not found.',
    ));

    const node: AnimeScreenshotNode = {
      pull_hash: screenshot.hash,
      original: screenshot.url,
      preview: screenshotM.url,
    };

    this._doc.screenshots.push(node);
    await this._save();

    Logger.info(`[${this.RepositoryName}]: New screenshot was uploaded. [id=${this._doc.id};actorId=${actorId}]`);

    return node;
  }



  /** Remove screenshot. Will save the document. @todo rework */
  async removeScreenshot(hash: string, actorId: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const screenshot = this._doc.screenshots.find(el => el.pull_hash === hash);
    if (!screenshot) return;

    await NekomiUploadService.deleteFile(NekomiUploadService.getId(screenshot.original), actorId, true);

    this._doc.screenshots = this._doc.screenshots.filter(el => el.pull_hash !== hash);
    await this._save();

    Logger.info(`[${this.RepositoryName}]: Screenshot was removed. [id=${this._doc.id};actorId=${actorId};hash=${hash}]`);
  }



  setMalId(input: number | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Assert to null if id is below zero
    if (input !== null && input < 0) input = null;

    this._doc.mal_id = z.int().nullable().parse(input);
  }



  setIMDBId(input: string | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Assert to null if there are no length
    if (input?.length === 0) input = null;

    this._doc.imdb_id = z.string().nullable().parse(input);
  }



  setHikkaSlug(input: string | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Assert to null if there are no length
    if (input?.length === 0) input = null;

    this._doc.hikka_slug = z.string().nullable().parse(input);
  }



  setSynopsis(input: {
    en?: string | null,
    ua?: string | null,
  }) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const _setSynopsis = (value: string | null, key: keyof Pick<AnimeEntity, 'synopsis_en' | 'synopsis_ua'>) => {
      // Assert to null if there are no length
      if (value?.length === 0) value = null;
      if (value?.length) value = trimString(value);

      this._doc![key] = z.string().max(AnimeValidators.limits.MAX_SYNOPSIS_LENGTH).nullable().parse(value);
    };

    if (input.en !== undefined) _setSynopsis(input.en, 'synopsis_en');
    if (input.ua !== undefined) _setSynopsis(input.ua, 'synopsis_ua');
  }



  /** Set whether poster is hero */
  setHeroPoster(hash: string, isHero: boolean) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const node = this._doc.posters.find(el => el.pull_hash === hash);
    if (!node) throw new NekoError('sys:not_found', `Poster with hash "${hash}" is not found`);

    node.is_hero = isHero;
  }



  setContentSeason(input: number | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.content_season = z.number().nullable().parse(input);
  }



  setYear(year: number | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    if (year !== null) year = z.int().nonnegative().parse(year);

    this._doc.year = year;
  }



  setEpisodesTotal(value: number | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Assert to null if total is zero
    if (value !== null && value < 0) value = null;

    this._doc.episodes_total = z.int().nullable().parse(value);
  }



  setEpisodesReleased(value: number | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Assert to null if total is zero
    if (value !== null && value < 0) value = null;

    this._doc.episodes_released = z.int().nullable().parse(value);
  }



  setScore(input: {
    score?: number,
    scoredBy?: number
  }) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    if (input.score !== undefined) this._doc.score = +z.number().nonnegative().max(AnimeValidators.limits.MAX_SCORE).parse(input.score).toFixed(2);
    if (input.scoredBy !== undefined) this._doc.scored_by = z.int().nonnegative().parse(input.scoredBy);
  }



  setRelations(input: AnimeRelation[]) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = AnimeRelationSchema.array().parse(input);

    // Set only unique values
    this._doc.relations = Array.from(new Map(parsed.map(el => [el.mal_id, el])).values());
  }



  setStudios(input: AnimeStudio[]) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = AnimeStudioSchema.array().parse(input);

    // Set only unique values
    this._doc.studios = Array.from(new Map(parsed.map(el => [el.mal_id, el])).values());
  }



  setSchedule(input: AnimeSchedule[]) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = AnimeScheduleSchema.array().parse(input);

    // Set only unique values
    this._doc.schedule = Array.from(new Map(parsed.map(el => [el.episode, el])).values());
  }



  setGenres(input: ANIME_GENRE_ENUM[]) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = ANIME_GENRE_ENUM.array().parse(input);

    // Set only unique values
    this._doc.genres = Array.from(new Set(parsed));
  }



  setIsDMCARestricted(input: boolean) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = z.boolean().parse(input);

    this._doc.is_DMCA_restricted = parsed;
  }



  setEpisodesMeta(input: AnimeEpisode[]) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = AnimeEpisodeSchema.array().parse(input);

    // Set only unique values
    this._doc.episodes_meta = Array.from(new Map(parsed.map(el => [el.episode, el])).values());
  }



  setSyncedAt(ts: string | null, key: keyof Pick<AnimeEntity, 'episodes_synced_at' | 'about_synced_at'>) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = zISO.nullable().parse(ts);

    this._doc[key] = parsed;
  }



  setRating = (rating: ANIME_RATING_ENUM | null) => this.setTypedValue(rating, ANIME_RATING_ENUM, 'rating');
  setStatus = (status: ANIME_STATUS_ENUM | null) => this.setTypedValue(status, ANIME_STATUS_ENUM, 'status');
  setSeason = (season: ANIME_SEASON_ENUM | null) => this.setTypedValue(season, ANIME_SEASON_ENUM, 'season');
  setType = (type: ANIME_TYPE_ENUM | null) => this.setTypedValue(type, ANIME_TYPE_ENUM, 'type');



  /** Set typed value (rate, media, etc) */
  protected setTypedValue<T extends keyof Pick<AnimeEntity, 'rating' | 'type' | 'status' | 'season'>>(value: string | null, schema: ZodType, key: T) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = schema.nullable().parse(value);

    this._doc[key] = parsed as any;
  }
}



const AnimeRepository = new AnimeRepositoryClass(false);

export default AnimeRepository;