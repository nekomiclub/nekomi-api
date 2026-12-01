import ms from 'ms';
import z from 'zod';

import { ANIME_GENRE_ENUM } from '~/data/AnimePrimitives.js';
import { ArgumentTypes, zBoolean } from '~/interfaces/types.js';
import weightedJaccard from '~/lib/jaccard-similarity.js';
import AnimeRepository, { AnimeRepositoryClass } from '~/repositories/anime.repository.js';
import { AnimeMinified, AnimeMinifiedSchema, AnimePosterNodeSchema, AnimePublicSchema, AnimeScreenshotNodePublic, AnimeScreenshotNodePublicSchema } from '~/repositories/domain/anime.schema.js';
import CacheService from '~/services/CacheService.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exception.service.js';
import { registry } from '~/services/openapi/registry.js';
import { isEligible, isRequesterAPIValid } from '~/utils/auth-utils.js';
import { EndpointMiddlewares, HandleRequest, RequestHeaders, SendResponse } from '~/utils/http-utils.js';
import { stripMarkdown } from '~/utils/utils.js';

import { AnimeGetEpisodes, AnimeGetEpisodesSchema } from './_utils.js';



/** @see RequestQuerySchema#is_extended */
const AnimeExtendedSchema = z.object({
  posters: AnimePosterNodeSchema.array(),
  relations: AnimeMinifiedSchema.array(),
  screenshots: AnimeScreenshotNodePublicSchema.array()
});

const AnimeDataSchema = z.object({
  anime: AnimePublicSchema,

  /** @see query#is_extended */
  anime_extended: AnimeExtendedSchema.optional(),

  /** @see query#get_episodes */
  anime_episodes: AnimeGetEpisodesSchema.optional(),

  similar: AnimeMinifiedSchema.array().optional(),
});



const RequestParamsSchema = z.object({
  qr: z.string().nonempty()
});

const RequestQuerySchema = z.object({
  drop_synopsis_markdown: zBoolean.optional().describe('Drop synopsis makrdown. @default true'),
  is_extended: zBoolean.optional().describe('Get anime business-data (relations, screenshots). @requires Authorization (API Key)'),
  get_episodes: zBoolean.optional().describe('Get anime episodes. @requires Authorization (API Key)'),
  get_similar: zBoolean.optional().describe('Get similar titles by genres. @requires Authorization (API Key)'),
});

const ResponseSchema = CreateResponseSchema(AnimeDataSchema);



registry.registerPath({
  method: 'get',
  path: '/anime/{qr}',
  summary: 'Get anime by query',
  tags: ['Anime Router'],
  request: {
    params: RequestParamsSchema,
    query: RequestQuerySchema,
    headers: RequestHeaders(['weak_api_key', 'weak_auth'])
  },
  responses: {
    200: {
      description: 'Anime retrieved',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



const DocumentsCacheSchema = z.object({ id: z.string(), genres: ANIME_GENRE_ENUM.array() });
type IDocumentsCacheRecord = z.infer<typeof DocumentsCacheSchema>

const documentsCacheKey = 'GetAnime:Similar';
const documentsCache = new CacheService<IDocumentsCacheRecord[]>(documentsCacheKey, { ttl: ms('6h') });



/**
 * Get anime document
 */
const endpoint = HandleRequest(async (req, res) => {
  const { qr: query } = RequestParamsSchema.parse(req.params);
  const { drop_synopsis_markdown, is_extended, get_episodes, get_similar } = RequestQuerySchema.parse(req.query);

  const repo = new AnimeRepositoryClass();
  await repo.init({ $or: [{ id: query }, { slug: query }] });

  let isAPIKeyValid = false;

  const checkAPIKey = async (...args: ArgumentTypes<typeof isRequesterAPIValid>) => { return isAPIKeyValid = await isRequesterAPIValid(...args); };

  let anime: z.infer<typeof AnimeDataSchema.shape.anime>;
  let anime_extended: z.infer<typeof AnimeDataSchema.shape.anime_extended> | undefined;
  let anime_episodes: z.infer<typeof AnimeDataSchema.shape.anime_episodes> | undefined;
  let similar: z.infer<typeof AnimeDataSchema.shape.similar> | undefined;

  // Append general anime document
  const animeRefined = DTS.toAnimePublic(repo.document);

  // Drop markdown
  if (drop_synopsis_markdown ?? true) {
    if (animeRefined.synopsis_ua) animeRefined.synopsis_ua = stripMarkdown(animeRefined.synopsis_ua);
    if (animeRefined.synopsis_en) animeRefined.synopsis_en = stripMarkdown(animeRefined.synopsis_en);
  }

  anime = animeRefined;

  // Handle is_extended
  if (is_extended && isEligible(`is_extended`, await checkAPIKey(req, isAPIKeyValid))) {
    // Append anime_extended
    const relationsResults = await repo.find({ mal_id: { $in: repo.document.relations.map(el => el.mal_id) } });
    const relations: AnimeMinified[] = relationsResults.map(el => DTS.toAnimeRelationMinified(el, repo.document.relations.find(r => r.mal_id === el.mal_id)?.relation));

    const screenshots: AnimeScreenshotNodePublic[] = repo.document.screenshots.map(el => AnimeScreenshotNodePublicSchema.parse(el));

    anime_extended = AnimeExtendedSchema.parse({
      posters: repo.document.posters,
      relations,
      screenshots
    } satisfies z.infer<typeof AnimeExtendedSchema>);
  }

  // Handle get_episodes
  if (get_episodes && isEligible(`get_episodes`, await checkAPIKey(req, isAPIKeyValid))) {
    anime_episodes = await AnimeGetEpisodes(repo.document);
  }

  // Handle get_similar
  if (get_similar && isEligible(`get_similar`, await checkAPIKey(req, isAPIKeyValid))) {
    let docs = documentsCache.get(documentsCacheKey);

    if (!docs) {
      const res = await AnimeRepository.find({}, {
        project: {
          _id: 0,
          id: 1,
          genres: 1
        }
      });

      docs = DocumentsCacheSchema.array().parse(res);

      documentsCache.append({ id: documentsCacheKey, data: docs });
    }

    const weights = buildWeights(docs);

    const similarMatches = docs
      .filter(el => el.id !== anime.id)
      .map(el => ({
        doc: el,
        score: weightedJaccard(repo.document.genres, el.genres, weights),
        shared: repo.document.genres.filter((g) => el.genres.includes(g)),
      }))
      .filter((r) => r.shared.length > 0)
      .sort((x, y) => y.score - x.score || y.shared.length - x.shared.length)
      .slice(0, 10);

    similar = (await AnimeRepository.find({
      id: { $in: similarMatches.map(el => el.doc.id) },
      scored_by: { $gte: 15_000 }
    }, {
      sort: { score: 'desc' }
    })).map(DTS.toAnimeMinified);
  }



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Anime retrieved',
    data: {
      anime,
      anime_extended,
      anime_episodes,
      similar
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([], endpoint);



export const AnimeGetRouteSchemas = {
  RequestParamsSchema,
  RequestQuerySchema,
  ResponseSchema,
};



function buildWeights(docs: IDocumentsCacheRecord[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const d of docs)
    for (const g of new Set(d.genres)) df.set(g, (df.get(g) ?? 0) + 1);

  const weights = new Map<string, number>();
  for (const [g, count] of df) weights.set(g, Math.log(docs.length / count) + 1);
  return weights;
}