import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { GetFeedRouteSchema } from '~/api/http/GenericController/GetFeed.route.js';
import { GetHealthcheckRouteSchemas } from '~/api/http/GenericController/GetHealthcheck.route.js';
import { app } from '~/index.js';
import { ErrorResponseSchema } from '~/services/exceptions.service.js';



describe('GenericController', () => {
  describe('GET /healthcheck', () => {
    it('should return valid response schema', async () => {
      const res = await request(app)
        .get('/healthcheck')
        .expect(200);

      expect(GetHealthcheckRouteSchemas.ResponseSchema.safeParse(res.body).success).toBeTruthy();
    });
  });



  describe('GET /feed', () => {
    it('should return valid response schema', async () => {
      const res = await request(app)
        .get('/feed')
        .set('x-api-key', '~test')
        .expect(200);

      expect(GetFeedRouteSchema.ResponseSchema.safeParse(res.body));
    });



    it('should throw error if API key is invalid', async () => {
      const res = await request(app)
        .get('/feed')
        .set('x-api-key', '_invalid')
        .expect(401);

      expect(ErrorResponseSchema.safeParse(res.body).success).toBeTruthy();
    });
  });



  // describe('POST /feed', () => { });



  // describe('DELETE /feed/:anime_id', () => { });
});