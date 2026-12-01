import z from 'zod';

import AnimeRepository from '~/repositories/anime.repository.js';
import { AnimeMinified, AnimeMinifiedSchema } from '~/repositories/domain/anime.schema.js';
import { UserLibSchema, UserMinifiedSchema } from '~/repositories/domain/user.schema.js';
import { UserRepositoryClass } from '~/repositories/user.repository.js';
import DTS from '~/services/dts.service.js';
import { CreateResponseSchema, NekoError } from '~/services/exception.service.js';
import { Middleware } from '~/services/middleware.service.js';
import { registry } from '~/services/openapi/registry.js';
import { isRequesterAccountOwner, isRequesterAdmin } from '~/utils/auth-utils.js';
import { EndpointMiddlewares, HandleRequest, RequestHeaders, SendResponse } from '~/utils/http-utils.js';
import parseUserLibs from '~/utils/parse-user-libs.js';



const RequestParamsSchema = z.object({
  qr: z.string().nonempty(),
  libId: z.string().nonempty(),
});

const ResponseSchema = CreateResponseSchema(z.object({
  user: UserMinifiedSchema,
  libs: UserLibSchema.array(),
  catalog: AnimeMinifiedSchema.array(),
  pagination: RequestParamsSchema.optional(),
  is_owner: z.boolean(),
}));



registry.registerPath({
  method: 'get',
  path: '/user/{qr}/lib/{libId}',
  summary: 'Get user by query lib by id',
  tags: ['User Router'],
  request: {
    params: RequestParamsSchema,
    headers: RequestHeaders(['api_key', 'weak_auth'])
  },
  responses: {
    200: {
      description: 'User lib retrieved',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



/**
 * Get user lib
 */
const endpoint = HandleRequest(async (req, res) => {
  const { libId, qr: query } = RequestParamsSchema.parse(req.params);

  const repo = new UserRepositoryClass();
  await repo.init({ $or: [{ id: query }, { username: query }] });

  const lib = repo.document?.libs.find(el => el.id === libId);
  if (!lib) throw new NekoError(`sys:not_found`, `User lib "${libId}" is not found`);

  const is_owner = await isRequesterAccountOwner(req, repo.document.id);

  // Ensure that only owner or admin can retrieve private lib
  if (!lib.is_public) {
    if (!await isRequesterAdmin(req) && !is_owner) throw new NekoError('sys:action_prevented', `You are not eligible for retrieve user private lib`);
  }

  const documents = await AnimeRepository.find({ id: { $in: lib.anime_ids } });
  const catalog: AnimeMinified[] = documents.map(el => DTS.toAnimeMinified(el));

  const libs = await parseUserLibs(req, repo.document);
  const user = DTS.toUserMinified(repo.document);



  return res.status(200).json(SendResponse({
    ok: true,
    message: 'User lib retrieved',
    data: {
      libs,
      user,
      catalog,
      is_owner
    }
  }, ResponseSchema));
});



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const UserGetLibRouteSchemas = {
  RequestParamsSchema,
  ResponseSchema,
};