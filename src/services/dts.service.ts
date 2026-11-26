import conf from '~/conf.js';
import { AnimeDescribedGenres, AnimeDescribedRatings, AnimeNamedSeasons, AnimeNamedStatuses, AnimeNamedTypes } from '~/data/AnimePrimitives.js';
import { asCDNString } from '~/interfaces/BrandedIds.js';
import AnimeEntity, { AnimeExtended, AnimeExtendedSchema, AnimeMinified, AnimeMinifiedSchema, AnimePosterNode, AnimePosterNodePublic, AnimePosterNodePublicSchema, AnimePublic, AnimePublicSchema, AnimeScreenshotNode, AnimeScreenshotNodePublic, AnimeScreenshotNodePublicSchema, AnimeSearchResult, AnimeSearchResultSchema } from '~/repositories/domain/anime.schema.js';
import TeamEntity, { TeamMinified, TeamMinifiedSchema, TeamPublic, TeamPublicSchema, TeamSearchResult, TeamSearchResultSchema } from '~/repositories/domain/team.schema.js';
import UserEntity, { UserMinifiedSchema, UserPublicSchema, UserSearchResultSchema } from '~/repositories/domain/user.schema.js';
import { removeMarkdown } from '~/utils/utils.js';







class DTSClass {
  /** Exclude specified keys from the object and return modified instance */
  excludeKeys<T>(object: object, exclude: string[]): T {
    const instance = { ...object } as T;

    for (const key in object) {
      if (exclude.includes(key)) {
        delete instance[key];
      }
    }

    return instance;
  }



  /** Remove mongodb keys */
  parse<T extends object>(object: T): Omit<T, '_id'> {
    return this.excludeKeys(object, ['_id']);
  }



  // ---------------------------------------------------------------------------
  // Anime DTS
  // ---------------------------------------------------------------------------
  toAnimePublic = (input: AnimeEntity): AnimePublic => AnimePublicSchema.parse({
    ...input,
    poster: input.posters.find(el => el.is_hero)?.medium ?? input.posters[0]?.medium ?? conf.variables.default_anime_poster_url,
    genres: input.genres.map(el => AnimeDescribedGenres[el]),
    rating: input.rating ? AnimeDescribedRatings[input.rating] : undefined,
    status: input.status ? AnimeNamedStatuses[input.status] : undefined,
    season: input.season ? AnimeNamedSeasons[input.season] : undefined,
    type: input.type ? AnimeNamedTypes[input.type] : undefined,
    translation_status: getAnimeTranslationStatus(input),
  });

  toAnimeMinified = (input: AnimeEntity): AnimeMinified => AnimeMinifiedSchema.parse({
    ...input,
    title: input.title_ua ?? input.title_en ?? input.title_ja ?? 'Аніме без назви',
    poster: asCDNString(input.posters.find(el => el.is_hero)?.small ?? input.posters[0]?.small ?? conf.variables.default_anime_poster_url),
    year: input.year,
    translation_status: getAnimeTranslationStatus(input),
    genres: input.genres.map(el => AnimeDescribedGenres[el]),
    synopsis: removeMarkdown(input.synopsis_ua ?? input.synopsis_en ?? '') ?? undefined,
    rating: input.rating ? AnimeDescribedRatings[input.rating] : undefined,
    status: input.status ? AnimeNamedStatuses[input.status] : undefined,
    season: input.season ? AnimeNamedSeasons[input.season] : undefined,
    type: input.type ? AnimeNamedTypes[input.type] : undefined,
  });

  toAnimeRelationMinified = (input: AnimeEntity, relation_type?: string): AnimeMinified => AnimeMinifiedSchema.parse({
    ...this.toAnimeMinified(input),
    relation_type,
  });

  toAnimeExtended = (input: AnimeEntity): AnimeExtended => AnimeExtendedSchema.parse({
    ...this.toAnimeMinified(input),
    year: input.year,
    short_synopsis: removeMarkdown((input.synopsis_ua ?? input.synopsis_en)?.slice(0, 300) ?? '') ?? undefined,
    subtitle: input.title_en ?? input.title_ja,
    genres: input.genres.map(el => AnimeDescribedGenres[el]),
    rating: input.rating ? AnimeDescribedRatings[input.rating] : undefined,
    status: input.status ? AnimeNamedStatuses[input.status] : undefined,
    season: input.season ? AnimeNamedSeasons[input.season] : undefined,
    type: input.type ? AnimeNamedTypes[input.type] : undefined,
  });

  toAnimeSearchResult = (input: AnimeEntity): AnimeSearchResult => AnimeSearchResultSchema.parse({
    ...input,
    poster: asCDNString(input.posters.find(el => el.is_hero)?.small ?? input.posters[0]?.small ?? conf.variables.default_anime_poster_url),
    type: input.type ? AnimeNamedTypes[input.type] : undefined,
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



export function getAnimeTranslationStatus(input: AnimeEntity) {
  let translation_status: string | undefined;

  if (input.player.dubbed.length && input.player.subbed.length) translation_status = 'Повний';
  else if (input.player.dubbed.length && !input.player.subbed.length) translation_status = 'Тільки озв.';
  else if (!input.player.dubbed.length && input.player.subbed.length) translation_status = 'Тільки суб.';
  else if (!input.player.dubbed.length && !input.player.subbed.length) translation_status = undefined;

  return translation_status;
}