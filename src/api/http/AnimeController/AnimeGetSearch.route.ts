import z from 'zod';

import { AnimeSearchResult, AnimeSearchResultSchema } from '~/repositories/domain/anime.schema.js';
import { Middleware } from '~/services/MiddlewareService.js';
import { registry } from '~/services/openapi/registry.js';
import { CreateResponseSchema, EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';



const ResponseSchema = CreateResponseSchema(z.object({
  results: AnimeSearchResultSchema.array(),
}));



registry.registerPath({
  method: 'get',
  path: '/anime/search',
  summary: '[DISABLED] Search anime',
  tags: ['Anime Router'],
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
  const results: AnimeSearchResult[] = [];



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Animes searched',
    data: {
      results,
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const AnimeGetSearchRouteSchemas = {
  ResponseSchema,
};