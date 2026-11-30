import z from 'zod';

import conf from '~/conf.js';
import { ANIME_STATUS_ENUM, AnimeDescribedGenres, AnimeNamedTypes, AnimeNominativeNamedSeasons, AnimePossessiveNamedSeasons } from '~/data/AnimePrimitives.js';
import AnimeRepository from '~/repositories/anime.repository.js';
import { AnimeMinifiedSchema } from '~/repositories/domain/anime.schema.js';
import { FeedHydrated, FeedHydratedSchema } from '~/repositories/domain/feed.schema.js';
import FeedRepository from '~/repositories/feed.repository.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exception.service.js';
import { Middleware } from '~/services/middleware.service.js';
import { registry } from '~/services/openapi/registry.js';
import { EndpointMiddlewares, HandleRequest, RequestHeaders, SendResponse } from '~/utils/http-utils.js';
import { getAnimeSeason, getPreviousAnimeSeason, getSeasonWindow, getUTC, stripMarkdown } from '~/utils/utils.js';



const HomeFeedData = z.object({
  headliners: FeedHydratedSchema.array(),
  current_season: AnimeMinifiedSchema.array(),
  announcements: AnimeMinifiedSchema.array(),
  titles_of_the_year: AnimeMinifiedSchema.array(),
  previous_season_top: AnimeMinifiedSchema.array(),

  current_season_title: z.string(),
  previous_season_title: z.string()
});

const ResponseSchema = CreateResponseSchema(HomeFeedData);



registry.registerPath({
  method: 'get',
  path: '/feed',
  summary: 'Get feed',
  tags: ['Generic Router'],
  request: {
    headers: RequestHeaders(['api_key'])
  },
  responses: {
    200: {
      description: 'Feed retrieved',
      content: {
        'application/json': {
          schema: ResponseSchema,
        }
      }
    }
  }
});



/**
 * Get home feed data
 */
const endpoint = HandleRequest(async (req, res) => {
  const currentSeasonSlug = getAnimeSeason();
  const previousSeasonSlug = getPreviousAnimeSeason(-1);

  const data: z.infer<typeof HomeFeedData> = {
    headliners: [],
    current_season: [],
    announcements: [],
    titles_of_the_year: [],
    previous_season_top: [],
    current_season_title: AnimeNominativeNamedSeasons[currentSeasonSlug].name,
    previous_season_title: AnimePossessiveNamedSeasons[previousSeasonSlug].name
  };



  await Promise.all([
    // Hydrate headliner
    (async () => {
      const headlinerDocuments = await FeedRepository.find({});
      const headlinerAnimeDocuments = await AnimeRepository.find({ id: { $in: headlinerDocuments.map(el => el.anime_id) } });

      data.headliners = headlinerDocuments.map(hero => {
        const anime = headlinerAnimeDocuments.find(anime => hero.anime_id === anime.id);
        if (!anime) return undefined;

        const synopsis = anime.synopsis_ua ?? anime.synopsis_en;

        return {
          id: anime.id,
          slug: anime.slug,
          title: anime.title_ua ?? anime.title_en ?? anime.title_ja ?? 'Untitled',
          synopsis: synopsis ? stripMarkdown(synopsis) : undefined,
          poster: anime.posters.find(el => el.is_hero)?.original ?? anime.posters[0]?.original ?? conf.variables.default_anime_poster_url,
          cover: hero.cover_url,
          video: hero.video_url,
          logo: hero.logo_url,
          genres: anime.genres.map(el => AnimeDescribedGenres[el].name),
          type: anime.type ? AnimeNamedTypes[anime.type].name : undefined,
          screenshots: anime.screenshots.map(el => el.preview)
        } satisfies FeedHydrated;
      }).filter(el => Boolean(el)) as FeedHydrated[];
    })(),



    // Aggregate current_season
    (async () => {
      const currentSeasonDocuments = await AnimeRepository.find({
        season: currentSeasonSlug,
        year: getUTC().year,
        scored_by: { $gte: 1_000 }
      }, { limit: 20, sort: { score: 'desc' } });

      data.current_season = currentSeasonDocuments.map(DTS.toAnimeMinified);
    })(),



    // Aggregate announcements
    (async () => {
      const announcementDocuments = await AnimeRepository.find({
        status: ANIME_STATUS_ENUM.enum.ANNOUNCED
      }, { limit: 10, sort: { score: 'desc' } });

      data.announcements = announcementDocuments.map(DTS.toAnimeMinified);
    })(),



    // Aggregate titles_of_the_year
    (async () => {
      const window = getSeasonWindow(currentSeasonSlug);

      const titleOfTheYearDocuments = await AnimeRepository.find({
        $or: [
          { year: getUTC().year - 1, season: { $in: window.current } },
          { year: getUTC().year - 2, season: { $in: window.previous } },
        ],
        scored_by: { $gte: 10_000 }
      }, { limit: 20, sort: { score: 'desc' } });

      data.titles_of_the_year = titleOfTheYearDocuments.map(DTS.toAnimeMinified);
    })(),



    // Aggregate previous_season_top
    (async () => {
      let prevTopYear = getUTC().year;

      // If current month is january, decrease year by one
      if (getUTC().month === 0) prevTopYear = - 1;

      const previousSeasonTopDocuments = await AnimeRepository.find({
        season: previousSeasonSlug,
        year: prevTopYear,
        scored_by: { $gte: 10_000 }
      }, { limit: 15, sort: { score: 'desc' } });

      data.previous_season_top = previousSeasonTopDocuments.map(DTS.toAnimeMinified);
    })()
  ]);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Home feed retrieved',
    data,
  }, ResponseSchema));
}, { middlewares: ['checkAPIKey'] });



export default EndpointMiddlewares([
  Middleware.CheckAPIKey()
], endpoint);



export const GetFeedRouteSchema = {
  ResponseSchema
};