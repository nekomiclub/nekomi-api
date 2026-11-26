import z from 'zod';

import { ANIME_GENRE_ENUM, ANIME_RATING_ENUM, ANIME_SEASON_ENUM, ANIME_STATUS_ENUM, ANIME_TYPE_ENUM, AnimeDescribedRecord, AnimeNamedRecordSchema } from '~/data/AnimePrimitives.js';
import { zISO } from '~/interfaces/types.js';

/* --------------------- */
/* Poster & Screenshots  */
/* --------------------- */

export const AnimePosterNodeSchema = z.object({
  small: z.string(),
  medium: z.string(),
  original: z.string(),

  authorId: z.string().nullish(),
  is_hero: z.boolean(),
  pull_hash: z.string(),

  _unprocessedAuthorName: z.string().nullish(),
});

/** Anime poster node schema with omitted internal info */
export const AnimePosterNodePublicSchema = AnimePosterNodeSchema.omit({
  pull_hash: true,
  _unprocessedAuthorName: true
}).openapi('AnimePoster');

export const AnimeScreenshotNodeSchema = z.object({
  preview: z.string(),
  original: z.string(),
  pull_hash: z.string(),
});

/** Anime screenshot node schema with omitted internal info */
export const AnimeScreenshotNodePublicSchema = AnimeScreenshotNodeSchema.omit({
  pull_hash: true,
}).openapi('AnimeScreenshot');

/* --------------------- */
/* Relations & Studios   */
/* --------------------- */

export const AnimeRelationSchema = z.object({
  mal_id: z.number(),
  type: z.string(),
  relation: z.string(),
}).openapi('AnimeRelation');

export const AnimeStudioSchema = z.object({
  mal_id: z.number(),
  name: z.string(),
}).openapi('AnimeStudio');

/* --------------------- */
/* Player schemas        */
/* --------------------- */

export const AnimePlayerVODSchema = z.object({
  episode: z.number(),

  moonanime_vod: z.string().optional(),
  ashdi_vod: z.string().optional(),
  tortuga_vod: z.string().optional(),
}).openapi('AnimePlayerVOD');

export const AnimePlayerTeamSchema = z.object({
  id: z.string(),
  dubber_ids: z.string().array(),
  dubber_name: z.string(),
  vods: AnimePlayerVODSchema.array(),
}).openapi('AnimePlayerTeam');

export const AnimePlayerSchema = z.object({
  dubbed: AnimePlayerTeamSchema.array(),
  subbed: AnimePlayerTeamSchema.array(),
}).openapi('AnimePlayer');

/* --------------------- */
/* Episodes & Schedule   */
/* --------------------- */

export const AnimeEpisodeSchema = z.object({
  episode: z.number(),
  title: z.string(),
  aired: z.string().nullable(),
  score: z.number().nullable(),
  filler: z.boolean(),
  recap: z.boolean(),
}).openapi('AnimeEpisode');

export const AnimeScheduleSchema = z.object({
  episode: z.number(),
  airing_at: zISO,
}).openapi('AnimeSchedule');

/* --------------------- */
/* Base schema           */
/* --------------------- */

export const AnimeSchema = z.object({
  id: z.string(),
  mal_id: z.number().nullable(),
  imdb_id: z.string().nullable(),

  slug: z.string(),
  hikka_slug: z.string().nullable(),

  posters: AnimePosterNodeSchema.array(),

  /** @deprecated */
  hero_poster_author: z.string().nullish(),

  year: z.number().nullable(),

  episodes_total: z.number().nullable(),
  episodes_released: z.number().nullable(),

  title_ja: z.string().nullable(),
  title_en: z.string().nullable(),
  title_ua: z.string().nullable(),

  /** @todo rename to synonyms */
  title_synonims: z.string().array(),

  synopsis_en: z.string().nullable(),
  synopsis_ua: z.string().nullable(),

  score: z.number(),
  scored_by: z.number(),

  relations: AnimeRelationSchema.array(),
  studios: AnimeStudioSchema.array(),
  screenshots: AnimeScreenshotNodeSchema.array(),

  schedule: AnimeScheduleSchema.array(),

  player: AnimePlayerSchema,

  episodes_meta: AnimeEpisodeSchema.array(),

  /** @deprecated */
  ashdi_url: z.string().nullable(),

  genres: ANIME_GENRE_ENUM.array(),
  rating: ANIME_RATING_ENUM.nullable(),
  status: ANIME_STATUS_ENUM.nullable(),
  season: ANIME_SEASON_ENUM.nullable(),
  type: ANIME_TYPE_ENUM.nullable(),

  content_season: z.number().nullable(),

  updated_at: zISO,
  created_at: zISO,

  about_synced_at: zISO.nullable(),
  episodes_synced_at: zISO.nullable(),

  is_DMCA_restricted: z.boolean().optional(),
});

/* --------------------- */
/* DTS                   */
/* --------------------- */

export const AnimePublicSchema = AnimeSchema.pick({
  id: true,
  mal_id: true,
  imdb_id: true,
  slug: true,
  hikka_slug: true,
  year: true,
  episodes_total: true,
  episodes_released: true,
  title_en: true,
  title_ja: true,
  title_ua: true,
  title_synonims: true,
  synopsis_en: true,
  synopsis_ua: true,
  score: true,
  scored_by: true,
  studios: true,
  schedule: true,

  updated_at: true,
  created_at: true,

  about_synced_at: true,
  episodes_synced_at: true,

  is_DMCA_restricted: true,
}).extend({
  poster: z.string(),
  type: AnimeNamedRecordSchema.openapi('AnimeType').nullish(),
  season: AnimeNamedRecordSchema.openapi('AnimeSeason').nullish(),
  status: AnimeNamedRecordSchema.openapi('AnimeStatus').nullish(),
  rating: AnimeDescribedRecord.openapi('AnimeRating').nullish(),
  genres: AnimeDescribedRecord.openapi('AnimeGenre').array(),
  translation_status: z.string().optional(),
}).openapi('Anime');

export const AnimeMinifiedSchema = AnimeSchema.pick({
  id: true,
  slug: true,
  episodes_total: true,
  episodes_released: true,
  score: true,
  year: true,
}).extend({
  title: z.string(),
  synopsis: z.string().nullable(),
  poster: z.string(),
  relation_type: z.string().optional(),
  translation_status: z.string().optional(),
  genres: AnimeDescribedRecord.array(),
  type: AnimeNamedRecordSchema.openapi('AnimeType').nullish(),
  season: AnimeNamedRecordSchema.openapi('AnimeSeason').nullish(),
  status: AnimeNamedRecordSchema.openapi('AnimeStatus').nullish(),
  rating: AnimeDescribedRecord.openapi('AnimeRating').nullish(),
}).openapi('AnimeMinified');

export const AnimeExtendedSchema = AnimeMinifiedSchema.extend({
  year: z.number().nullable(),
  short_synopsis: z.string().optional(),
  subtitle: z.string().nullish(),
  type: AnimeNamedRecordSchema.openapi('AnimeType').optional(),
  season: AnimeNamedRecordSchema.openapi('AnimeSeason').optional(),
  status: AnimeNamedRecordSchema.openapi('AnimeStatus').optional(),
  rating: AnimeDescribedRecord.openapi('AnimeRating').optional(),
  genres: AnimeDescribedRecord.openapi('AnimeGenre').array(),
}).openapi('AnimeExtended');

export const AnimeSearchResultSchema = AnimeSchema.pick({
  id: true,
  slug: true,
  title_ua: true,
  title_en: true,
  score: true,
  episodes_released: true,
  episodes_total: true,
  year: true,
}).extend({
  poster: z.string(),
  type: AnimeNamedRecordSchema.optional(),
}).openapi('AnimeSearchResult');

/* --------------------- */
/* Repository schemas    */
/* --------------------- */

const l = {
  MAX_TITLE_LENGTH: 256,
  MAX_SYNONIMS: 20,
  MAX_SLUG_LENGTH: 384,
  MAX_SYNOPSIS_LENGTH: 5000,
  MAX_SCORE: 10,
};

export const AnimeValidators = {
  limits: l,

  title: z.string().max(l.MAX_TITLE_LENGTH).optional(),
  synonyms: z.string().max(l.MAX_TITLE_LENGTH).array().max(l.MAX_SYNONIMS),
};

export const CreateAnimeSchema = z.object({

});

/* --------------------- */
/* Inferred types        */
/* --------------------- */

export type AnimePosterNode = z.infer<typeof AnimePosterNodeSchema>
export type AnimePosterNodePublic = z.infer<typeof AnimePosterNodePublicSchema>
export type AnimeScreenshotNode = z.infer<typeof AnimeScreenshotNodeSchema>
export type AnimeScreenshotNodePublic = z.infer<typeof AnimeScreenshotNodePublicSchema>

export type AnimeRelation = z.infer<typeof AnimeRelationSchema>
export type AnimeStudio = z.infer<typeof AnimeStudioSchema>

export type AnimePlayerVOD = z.infer<typeof AnimePlayerVODSchema>
export type AnimePlayerTeam = z.infer<typeof AnimePlayerTeamSchema>
export type AnimePlayer = z.infer<typeof AnimePlayerSchema>

export type AnimeEpisode = z.infer<typeof AnimeEpisodeSchema>
export type AnimeSchedule = z.infer<typeof AnimeScheduleSchema>

export type AnimeEntity = z.infer<typeof AnimeSchema>
export type AnimePublic = z.infer<typeof AnimePublicSchema>
export type AnimeMinified = z.infer<typeof AnimeMinifiedSchema>
export type AnimeExtended = z.infer<typeof AnimeExtendedSchema>
export type AnimeSearchResult = z.infer<typeof AnimeSearchResultSchema>

export type ICreateAnimeEntityPayload = z.infer<typeof CreateAnimeSchema>



export default AnimeEntity;