import z from 'zod';

import { TeamSearchResultSchema } from '~/repositories/domain/team.schema.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exceptions.service.js';
import { registry } from '~/services/openapi/registry.js';
import { TeamSearchService } from '~/services/search.service.js';
import { EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';



const RequestQueryParamsSchema = z.object({
  q: z.string(),
});

const ResponseSchema = CreateResponseSchema(z.object({
  results: TeamSearchResultSchema.array()
}));



registry.registerPath({
  method: 'get',
  path: '/team/search',
  summary: 'Search teams',
  tags: ['Team Router'],
  request: {
    query: RequestQueryParamsSchema
  },
  responses: {
    200: {
      description: 'Teams searched',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



const endpoint = HandleRequest(async (req, res) => {
  const { q } = RequestQueryParamsSchema.parse(req.query);

  const search = await TeamSearchService.search(q);
  const results = search.map(DTS.toTeamSearchResult);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Teams searched',
    data: {
      results,
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([], endpoint);



export const TeamGetSearchRouteSchemas = {
  ResponseSchema,
};