import z from 'zod';

import { UserSearchResultSchema } from '~/domain/user.schema.js';
import { UserRepositoryClass } from '~/repositories/user.repository.js';
import { Middleware } from '~/services/MiddlewareService.js';
import { registry } from '~/services/openapi/registry.js';
import { SearchServiceQueryParamsSchema } from '~/services/SearchService.js';
import { CreateResponseSchema, EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';



const RequestQuerySchema = SearchServiceQueryParamsSchema;

const ResponseSchema = CreateResponseSchema(z.object({
  results: UserSearchResultSchema.array()
}));



registry.registerPath({
  method: 'get',
  path: '/user/search',
  summary: 'Search users',
  tags: ['User Router'],
  request: {
    query: RequestQuerySchema,
  },
  responses: {
    200: {
      description: 'Users searched',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



/**
 * Search users
 */
const endpoint = HandleRequest(async (req, res) => {
  const repo = new UserRepositoryClass();



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Users searched',
    data: {
      results: [],
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const UserGetSearchRouteSchemas = {
  ResponseSchema
};