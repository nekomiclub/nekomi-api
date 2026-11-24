import z from 'zod';

import { zISO } from '~/interfaces/types.js';
import AnimeRepository from '~/repositories/anime.repository.js';
import { AnimeMinifiedSchema } from '~/repositories/domain/anime.schema.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exception.service.js';
import { Middleware } from '~/services/middleware.service.js';
import { registry } from '~/services/openapi/registry.js';
import { EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';




const RequestQuerySchema = z.object({
  iso: zISO
});

const ResponseSchema = CreateResponseSchema(z.object({
  results: AnimeMinifiedSchema.extend({
    episode: z.number(),
    time: z.string()
  }).openapi('AnimeMinifiedSchedule').array()
}));



registry.registerPath({
  method: 'get',
  path: '/anime/schedule',
  summary: 'Get anime schedule',
  tags: ['Anime Router'],
  request: {
    query: RequestQuerySchema
  },
  responses: {
    200: {
      description: 'Schedule retrieved',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



/**
 * Get anime episodes with pagination
 */
const endpoint = HandleRequest(async (req, res) => {
  const { iso } = RequestQuerySchema.parse(req.query);

  const items = await AnimeRepository.find({
    'schedule.airing_at': { $regex: `^${iso.split('T')[0]}` },
  }, { sort: { score: 'desc' } });

  const results: z.infer<typeof ResponseSchema.shape.data.shape.results> = [];

  items.forEach(el => {
    const episode = el.schedule.find(el => el.airing_at.includes(iso.split('T')[0]));
    if (!episode) return;

    results.push({
      ...DTS.toAnimeMinified(el),
      episode: episode.episode,
      time: episode.airing_at
    });
  });


  return res.status(200).json(SendResponse({
    ok: true,
    message: `Schedule retrieved`,
    data: {
      results
    }
  }, ResponseSchema));
}, { middlewares: ['checkAPIKey'] });



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const AnimeGetEpisodesRouteSchemas = {
  RequestQuerySchema,
  ResponseSchema,
};