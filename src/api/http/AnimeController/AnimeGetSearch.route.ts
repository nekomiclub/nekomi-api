import z from 'zod';

import { AnimeSearchResultSchema } from '~/repositories/domain/anime.schema.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exceptions.service.js';
import { registry } from '~/services/openapi/registry.js';
import { AnimeSearchService } from '~/services/search.service.js';
import { EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';



const RequestQueryParamsSchema = z.object({
  q: z.string(),
});

const ResponseSchema = CreateResponseSchema(z.object({
  results: AnimeSearchResultSchema.array(),
}));



registry.registerPath({
  method: 'get',
  path: '/anime/search',
  summary: 'Search anime',
  tags: ['Anime Router'],
  request: {
    query: RequestQueryParamsSchema
  },
  responses: {
    200: {
      description: 'Anime searched',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



/**
 * Search anime documents
 */
const endpoint = HandleRequest(async (req, res) => {
  const { q } = RequestQueryParamsSchema.parse(req.query);

  const search = await AnimeSearchService.search(q);
  const results = search.map(DTS.toAnimeSearchResult);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Animes searched',
    data: {
      results,
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([], endpoint);



export const AnimeGetSearchRouteSchemas = {
  RequestQueryParamsSchema,
  ResponseSchema,
};