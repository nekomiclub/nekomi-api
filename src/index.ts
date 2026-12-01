import './services/openapi/setup.js';

import bodyParser from 'body-parser';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import * as migrate from 'migrate-mongo';

import { Middleware } from '~/services/middleware.service.js';
import Mongo from '~/services/mongo-db.service.js';
import { setupSearch } from '~/services/search.service.js';
import env from '~/utils/env.js';

import AnimeRouter from './api/http/AnimeController/_router.js';
import AuthRouter from './api/http/AuthController/_router.js';
import GenericRouter from './api/http/GenericController/_router.js';
import TeamRouter from './api/http/TeamController/_router.js';
import UserRouter from './api/http/UserController/_router.js';
import conf, { isProduction, isTesting } from './conf.js';
import Runtime from './runtime.js';
import Logger from './services/logger.service.js';
import swaggerRouter from './services/openapi/swagger.js';




//* === Declare HTTP server
export const app = express();

//* === Use HTTP middlewares
app.set('trust proxy', 1);

app.use(cookieParser());
app.use(bodyParser.json({ limit: '200kb' }));
app.use(Middleware.TraceRequest());

app.use(cors({
  origin: [conf.variables.nekomi_nextjs_url],
  credentials: true,
}));

app.use(cors({
  origin: '*',
  credentials: false,
}));



//* === HTTP Routing
app.use('/docs', swaggerRouter);

app.use('/anime', AnimeRouter);
app.use('/team', TeamRouter);
app.use('/user', UserRouter);
app.use('/auth', AuthRouter);
app.use('/', GenericRouter);

app.use(Middleware.HandleNotFound());



async function runtime() {
  try {
    //* === Clear up console
    if (!isTesting) {
      console.clear();
      Logger.debug(`------------------ DRY RUN ------------------`);
    }



    //* === Establish database connection
    // await DatabaseService.connect();
    if (!isTesting) await Mongo.connect();



    // * === Run mongodb migrations
    if (isProduction && !isTesting) {
      if (!Mongo.database || !Mongo.client) throw new Error('MongoDB is not initialized');

      const migrationStatus = await migrate.status(Mongo.database);
      const pendingMigrations = migrationStatus.filter(el => el.appliedAt === 'PENDING');

      if (pendingMigrations.length) {
        Logger.info(`[System:Migration]: Applying pending migrations (${pendingMigrations.length}) ... Scrips: ${pendingMigrations.map(el => el.fileName).join('; ')}`);

        const migrated = await migrate.up(Mongo.database, Mongo.client);

        if (migrated.length) Logger.info(`[System:Migration]: MongoDB migration succeeded. Executed: ${migrated.join('; ')}`);
      }
    }



    //* === Init search services
    if (!isTesting) await setupSearch();



    if (!isTesting) {
      //* === HTTP Server
      await new Promise(res => {
        app.listen(env('PORT'), env('HOST'), () => {
          Logger.debug(`[System:HTTP]: HTTP server started in ${conf.started_mode} mode at http://${env('HOST')}:${env('PORT')}`);

          res(1);
        });
      });

      console.log(`
      ----------------------------
      NEKOMI-API STARTED UP
      
      Date: ${conf.started_at}
      Mode: ${conf.started_mode}
      HTTP: http://${env('HOST')}:${env('PORT')}
      ----------------------------\n\n`);
    }



    if (!isTesting) await Runtime();
  } catch (e) {
    Logger.error(`[System:Init]: An error occured while booting up entry function`, e);

    // Await logs to write before exit
    setTimeout(() => {
      process.exit(1);
    }, 100);
  }
}

runtime();