import z from 'zod';

import { UserSearchResultSchema } from '~/repositories/domain/user.schema.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema } from '~/services/exceptions.service.js';
import { registry } from '~/services/openapi/registry.js';
import { UserSearchService } from '~/services/search.service.js';
import { EndpointMiddlewares, HandleRequest, SendResponse } from '~/utils/http-utils.js';



const RequestQueryParamsSchema = z.object({
  q: z.string(),
});

const ResponseSchema = CreateResponseSchema(z.object({
  results: UserSearchResultSchema.array()
}));



registry.registerPath({
  method: 'get',
  path: '/user/search',
  summary: 'Search users',
  tags: ['User Router'],
  request: {
    query: RequestQueryParamsSchema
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
  const { q } = RequestQueryParamsSchema.parse(req.query);

  const search = await UserSearchService.search(q);
  const results = search.map(DTS.toUserSearchResult);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Users searched',
    data: {
      results,
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([], endpoint);



export const UserGetSearchRouteSchemas = {
  ResponseSchema
};