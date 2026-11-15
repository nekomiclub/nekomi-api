import z from 'zod';

import { TeamSearchResultSchema } from '~/repositories/domain/team.schema.js';
import { Middleware } from '~/services/MiddlewareService.js';
import { registry } from '~/services/openapi/registry.js';
import { CreateResponseSchema, EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';



const ResponseSchema = CreateResponseSchema(z.object({
  results: TeamSearchResultSchema.array()
}));



registry.registerPath({
  method: 'get',
  path: '/team/search',
  summary: '[DISABLED] Search teams',
  tags: ['Team Router'],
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
  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Teams searched',
    data: {
      results: [],
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const TeamGetSearchRouteSchemas = {
  ResponseSchema,
};