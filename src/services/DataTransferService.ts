import { HydratedDocument } from 'mongoose';
import z, { ZodSchema } from 'zod';

import conf from '~/conf.js';
import { AnimeDescribedGenres, AnimeDescribedRatings, AnimeNamedRecordSchema } from '~/data/AnimePrimitives.js';
import { asCDNString } from '~/interfaces/BrandedIds.js';
import AnimeEntity, { AnimeExtended, AnimeExtendedSchema, AnimeMinified, AnimeMinifiedSchema, AnimePosterNode, AnimeScreenshotNode, AnimeSearchResult, AnimeSearchResultSchema } from '~/repositories/domain/anime.schema.js';
import TeamEntity, { TeamEntityMinified, TeamEntitySearchResult, TeamMinifiedSchema, TeamSearchResultSchema } from '~/repositories/domain/team.schema.js';
import UserEntity, { UserEntityMinified, UserEntitySearchResult, UserMinifiedSchema, UserSearchResultSchema } from '~/repositories/domain/user.schema.js';



/**
 * Exclude specified keys from provided object
 * 
 * @returns object copy without specified keys
 */
function excludeKeys<T>(object: object, exclude: string[]): T {
  const instance = { ...object } as T;

  // Exclude mongodb keys by default
  exclude.push('_id');
  exclude.push('__v');

  for (const key in object) {
    if (exclude.includes(key)) {
      instance[key] = undefined;
    }
  }

  return instance;
}



/** 
 * Pick specified keys from provided object
 * 
 * @returns object copy with specified keys
 */
function pickKeys<T>(object: object, include: string[]): T {
  const instance = {} as T;

  include.forEach(key => {
    instance[key] = object[key];
  });

  return instance;
}



class DTSClass {
  excludeKeys = excludeKeys;
  pickKeys = pickKeys;

  /** Parse mongodb HydratedDocument to plain object with excluded default __v keys */
  parse<T = any>(object: HydratedDocument<any> | any): T {
    // Convert HydratedDocument into plain object
    if ('toObject' in object) object = object.toObject();

    return excludeKeys(object, []);
  }

  /** @deprecated idk */
  refine<S extends ZodSchema>(payload: any, schema: S): z.infer<S> {
    return schema.parse(payload);
  }



  anime(object: HydratedDocument<AnimeEntity> | AnimeEntity, exposed?: boolean): AnimeEntity {
    const keys: (keyof AnimeEntity)[] = [
      'posters',
      'relations',
      'screenshots',
      'player',
      'episodes_meta',
      'updated_at',
      'created_at',
      'about_synced_at',
      'episodes_synced_at',
      'is_DMCA_restricted',
      'ashdi_url',
    ];

    // Convert HydratedDocument into plain object
    if ('toObject' in object) object = object.toObject();

    return excludeKeys(object, exposed ? [] : keys);
  }



  toAnimeMinified(payload: AnimeEntity): AnimeMinified {
    return AnimeMinifiedSchema.parse({
      ...payload,
      title: payload.title_ua ?? payload.title_en ?? payload.title_ja ?? 'Аніме без назви',
      poster: asCDNString(payload.posters.find(el => el.is_hero)?.small ?? payload.posters[0]?.small ?? conf.variables.default_anime_poster_url),
      genres: payload.genres.map(el => AnimeDescribedGenres[el])
    } satisfies AnimeMinified);
  }



  toAnimeExtended(payload: AnimeEntity): AnimeExtended {
    return AnimeExtendedSchema.parse({
      ...this.toAnimeMinified(payload),
      year: payload.year,
      short_synopsis: (payload.synopsis_ua ?? payload.synopsis_en)?.slice(0, 300),
      subtitle: payload.title_en ?? payload.title_ja,
      type: payload.type ? AnimeNamedRecordSchema[payload.type] : undefined,
      season: payload.season ? AnimeNamedRecordSchema[payload.season] : undefined,
      status: payload.status ? AnimeNamedRecordSchema[payload.status] : undefined,
      rating: payload.rating ? AnimeDescribedRatings[payload.rating] : undefined,
      genres: payload.genres.map(el => AnimeDescribedGenres[el]),
    } satisfies AnimeExtended);
  }



  toAnimeSearchResult(payload: AnimeEntity): AnimeSearchResult {
    return AnimeSearchResultSchema.parse({
      ...payload,
      poster: asCDNString(payload.posters.find(el => el.is_hero)?.small ?? payload.posters[0]?.small ?? conf.variables.default_anime_poster_url),
      type: payload.type ? AnimeNamedRecordSchema[payload.type] : undefined,
    } satisfies AnimeSearchResult);
  }



  animePoster(object: AnimePosterNode): AnimePosterNode {
    const keys: (keyof AnimePosterNode)[] = [
      '_unprocessedAuthorName',
      'pull_hash'
    ];

    return excludeKeys(object, keys);
  }



  animeScreenshot(object: AnimeScreenshotNode): AnimeScreenshotNode {
    const keys: (keyof AnimeScreenshotNode)[] = [
      'pull_hash'
    ];

    return excludeKeys(object, keys);
  }



  team(object: HydratedDocument<TeamEntity> | TeamEntity, exposed?: boolean): TeamEntity {
    const keys: (keyof TeamEntity)[] = [
      'members'
    ];

    // Convert HydratedDocument into plain object
    if ('toObject' in object) object = object.toObject();

    return excludeKeys(object, exposed ? [] : keys);
  }



  toTeamMinified(payload: TeamEntity): TeamEntityMinified {
    return TeamMinifiedSchema.parse(payload);
  }



  toTeamSearchResult(payload: TeamEntity): TeamEntitySearchResult {
    return TeamSearchResultSchema.parse({
      ...DTS.toTeamMinified(payload),
      short_about: payload.about?.slice(0, 200)
    } satisfies TeamEntitySearchResult);
  }



  user(object: HydratedDocument<UserEntity> | UserEntity, exposed?: boolean): UserEntity {
    const keys: (keyof UserEntity)[] = [
      'roles',
      'libs',
      'view_progress',
      'telegram_id',
      'created_at',
      'updated_at',
      'email',
      'restrictions',
      'sessions',
      'subscriptions',
    ];

    // Convert HydratedDocument into plain object
    if ('toObject' in object) object = object.toObject();

    return excludeKeys(object, exposed ? [] : keys);
  }



  toUserMinified(payload: UserEntity): UserEntityMinified {
    return UserMinifiedSchema.parse(payload);
  }



  toUserSearchResult(payload: UserEntity): UserEntitySearchResult {
    return UserSearchResultSchema.parse(payload);
  }
}



const DTS = new DTSClass();

export default DTS;