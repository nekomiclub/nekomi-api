import z from 'zod';

import AnimeEntity, { AnimeSearchResult,AnimeSearchResultSchema } from '~/domain/anime.schema.js';
import { AnimeRepositoryClass } from '~/repositories/AnimeRepository.js';
import DTS from '~/services/DataTransferService.js';
import { Middleware } from '~/services/MiddlewareService.js';
import { registry } from '~/services/openapi/registry.js';
import { AnimeSearch, RequestSearch, SearchServiceQueryParamsSchema } from '~/services/SearchService.js';
import { CreateResponseSchema, EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';
import { PaginationSchema } from '~/utils/pagination.js';



const RequestQuerySchema = SearchServiceQueryParamsSchema;

const ResponseSchema = CreateResponseSchema(z.object({
  results: AnimeSearchResultSchema.array(),
  pagination: PaginationSchema.optional()
}));



registry.registerPath({
  method: 'get',
  path: '/anime/search',
  summary: 'Search anime',
  tags: ['Anime Router'],
  request: {
    query: RequestQuerySchema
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
  const repo = new AnimeRepositoryClass();
  const { results: raw, pagination } = await RequestSearch<AnimeEntity>(req, repo, AnimeSearch);

  const results: AnimeSearchResult[] = raw.map(result => DTS.toAnimeSearchResult(result));



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Animes searched',
    data: {
      results,
      pagination
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const AnimeGetSearchRouteSchemas = {
  RequestQuerySchema,
  ResponseSchema,
};