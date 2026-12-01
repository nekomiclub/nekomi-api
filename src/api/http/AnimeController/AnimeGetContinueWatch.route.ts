import z from 'zod';

import { zCommaArray } from '~/interfaces/types.js';
import AnimeRepository from '~/repositories/anime.repository.js';
import { AnimeMinified, AnimeMinifiedSchema } from '~/repositories/domain/anime.schema.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exception.service.js';
import { Middleware } from '~/services/middleware.service.js';
import { registry } from '~/services/openapi/registry.js';
import { EndpointMiddlewares, HandleRequest, RequestHeaders, SendResponse } from '~/utils/http-utils.js';



const RequestQuerySchema = z.object({
  anime_ids: zCommaArray
});

const ResponseSchema = CreateResponseSchema(AnimeMinifiedSchema.array());



registry.registerPath({
  method: 'get',
  path: '/anime/continue-watch',
  summary: 'Get continue watch',
  tags: ['Anime Router'],
  request: {
    query: RequestQuerySchema,
    headers: RequestHeaders(['api_key'])
  },
  responses: {
    200: {
      description: 'Continue watch items parsed',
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
  const { anime_ids } = RequestQuerySchema.parse(req.query);

  const docs = await AnimeRepository.find({ id: { $in: anime_ids } });

  const data: AnimeMinified[] = docs.map(DTS.toAnimeMinified);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Continue watch items parsed',
    data,
  }, ResponseSchema));
}, { middlewares: ['checkAPIKey'] });



export default EndpointMiddlewares([
  Middleware.CheckAPIKey()
], endpoint);



export const GetFeedRouteSchema = {
  RequestQuerySchema,
  ResponseSchema,
};