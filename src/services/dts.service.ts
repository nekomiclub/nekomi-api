import conf from '~/conf.js';
import { AnimeDescribedGenres, AnimeDescribedRatings, AnimeNamedRecordSchema, AnimeNamedSeasons, AnimeNamedStatuses, AnimeNamedTypes } from '~/data/AnimePrimitives.js';
import { asCDNString } from '~/interfaces/BrandedIds.js';
import AnimeEntity, { AnimeExtended, AnimeExtendedSchema, AnimeMinified, AnimeMinifiedSchema, AnimePosterNode, AnimePosterNodePublic, AnimePosterNodePublicSchema, AnimePublic, AnimePublicSchema, AnimeScreenshotNode, AnimeScreenshotNodePublic, AnimeScreenshotNodePublicSchema, AnimeSearchResult, AnimeSearchResultSchema } from '~/repositories/domain/anime.schema.js';
import TeamEntity, { TeamMinified, TeamMinifiedSchema, TeamPublic, TeamPublicSchema, TeamSearchResult, TeamSearchResultSchema } from '~/repositories/domain/team.schema.js';
import UserEntity, { UserMinifiedSchema, UserPublicSchema, UserSearchResultSchema } from '~/repositories/domain/user.schema.js';



/**
 * Exclude specified keys from provided object
 * 
 * @returns object copy without specified keys
 * @deprecated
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



class DTSClass {
  excludeKeys = excludeKeys;



  // ---------------------------------------------------------------------------
  // Anime DTS
  // ---------------------------------------------------------------------------
  toAnimePublic = (input: AnimeEntity): AnimePublic => AnimePublicSchema.parse({
    ...input,
    poster: input.posters.find(el => el.is_hero)?.medium ?? input.posters[0]?.medium ?? conf.variables.default_anime_poster_url,
    genres: input.genres.map(el => AnimeDescribedGenres[el]),
    rating: input.rating && AnimeDescribedRatings[input.rating],
    status: input.status && AnimeNamedStatuses[input.status],
    season: input.season && AnimeNamedSeasons[input.season],
    type: input.type && AnimeNamedTypes[input.type],
  });

  toAnimeMinified = (input: AnimeEntity): AnimeMinified => AnimeMinifiedSchema.parse({
    ...input,
    title: input.title_ua ?? input.title_en ?? input.title_ja ?? 'Аніме без назви',
    poster: asCDNString(input.posters.find(el => el.is_hero)?.small ?? input.posters[0]?.small ?? conf.variables.default_anime_poster_url),
    genres: input.genres.map(el => AnimeDescribedGenres[el])
  });

  toAnimeExtended = (input: AnimeEntity): AnimeExtended => AnimeExtendedSchema.parse({
    ...this.toAnimeMinified(input),
    year: input.year,
    short_synopsis: (input.synopsis_ua ?? input.synopsis_en)?.slice(0, 300),
    subtitle: input.title_en ?? input.title_ja,
    type: input.type ? AnimeNamedRecordSchema[input.type] : undefined,
    season: input.season ? AnimeNamedRecordSchema[input.season] : undefined,
    status: input.status ? AnimeNamedRecordSchema[input.status] : undefined,
    rating: input.rating ? AnimeDescribedRatings[input.rating] : undefined,
    genres: input.genres.map(el => AnimeDescribedGenres[el]),
  });

  toAnimeSearchResult = (input: AnimeEntity): AnimeSearchResult => AnimeSearchResultSchema.parse({
    ...input,
    poster: asCDNString(input.posters.find(el => el.is_hero)?.small ?? input.posters[0]?.small ?? conf.variables.default_anime_poster_url),
    type: input.type ? AnimeNamedRecordSchema[input.type] : undefined,
  });

  toAnimePosterNodePublic = (input: AnimePosterNode): AnimePosterNodePublic => AnimePosterNodePublicSchema.parse(input);
  toAnimeScreenshotNodePublic = (input: AnimeScreenshotNode): AnimeScreenshotNodePublic => AnimeScreenshotNodePublicSchema.parse(input);



  // ---------------------------------------------------------------------------
  // Team DTS
  // ---------------------------------------------------------------------------
  toTeamPublic = (input: TeamEntity): TeamPublic => TeamPublicSchema.parse(input);
  toTeamMinified = (payload: TeamEntity): TeamMinified => TeamMinifiedSchema.parse(payload);

  toTeamSearchResult(payload: TeamEntity): TeamSearchResult {
    return TeamSearchResultSchema.parse({
      ...DTS.toTeamMinified(payload),
      short_about: payload.about?.slice(0, 200)
    } satisfies TeamSearchResult);
  }



  // ---------------------------------------------------------------------------
  // User DTS
  // ---------------------------------------------------------------------------
  toUserPublic = (payload: UserEntity) => UserPublicSchema.parse(payload);
  toUserMinified = (payload: UserEntity) => UserMinifiedSchema.parse(payload);
  toUserSearchResult = (payload: UserEntity) => UserSearchResultSchema.parse(payload);
}



/** Data Transformation Service */
const DTS = new DTSClass();

export default DTS;