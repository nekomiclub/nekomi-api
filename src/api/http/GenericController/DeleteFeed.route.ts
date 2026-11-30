import z from 'zod';

import { ROLE_PERMISSION_ENUM } from '~/repositories/domain/role.schema.js';
import { FeedRepositoryClass } from '~/repositories/feed.repository.js';
import { CreateResponseSchema } from '~/services/exception.service.js';
import { Middleware } from '~/services/middleware.service.js';
import { registry } from '~/services/openapi/registry.js';
import { EndpointMiddlewares, HandleRequest, RequestHeaders, SendResponse } from '~/utils/http-utils.js';



const RequestParamsSchema = z.object({
  anime_id: z.string().nonempty()
});

const ResponseSchema = CreateResponseSchema(z.object({}));



registry.registerPath({
  method: 'delete',
  path: '/feed/{anime_id}',
  summary: 'Delete feed record',
  tags: ['Generic Router'],
  request: {
    params: RequestParamsSchema,
    headers: RequestHeaders(['api_key', 'auth'])
  },
  responses: {
    200: {
      description: 'Feed record has been deleted',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



const endpoint = HandleRequest(async (req, res) => {
  const params = RequestParamsSchema.parse(req.params);

  const repo = new FeedRepositoryClass();

  await repo.deleteOne(params.anime_id);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'Feed record has been deleted',
    data: {}
  }, ResponseSchema));
}, { middlewares: ['checkAPIKey', 'checkAccess'] });



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
  Middleware.CheckAccess([ROLE_PERMISSION_ENUM.enum.ABSOLUTE]),
], endpoint);



export const PostFeedRouteSchema = {
  RequestParamsSchema,
  ResponseSchema,
};