import express from 'express';

import AnimeGetContinueWatchRoute from '~/api/http/AnimeController/AnimeGetContinueWatch.route.js';
import AnimeGetScheduleRoute from '~/api/http/AnimeController/AnimeGetSchedule.route.js';

import AnimeGetRoute from './AnimeGet.route.js';
import AnimeGetEpisodesRoute from './AnimeGetEpisodes.route.js';
import AnimeGetForceParseRoute from './AnimeGetForceParse.route.js';
import AnimeGetSearchRoute from './AnimeGetSearch.route.js';



const AnimeRouter = express.Router();



AnimeRouter.get('/search', AnimeGetSearchRoute);
AnimeRouter.get('/schedule', AnimeGetScheduleRoute);
AnimeRouter.get('/continue-watch', AnimeGetContinueWatchRoute);

AnimeRouter.get('/:qr', AnimeGetRoute);
AnimeRouter.get('/:qr/episodes', AnimeGetEpisodesRoute);
AnimeRouter.get('/:qr/parse', AnimeGetForceParseRoute);

// AnimeRouter.post('/');

// AnimeRouter.patch('/:id');

// AnimeRouter.delete('/:id');



export default AnimeRouter;