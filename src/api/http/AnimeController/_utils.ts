import z from 'zod';

import { TeamId } from '~/interfaces/BrandedIds.js';
import AnimeEntity, { AnimeEpisodeSchema, AnimePlayerSchema, AnimePlayerTeam } from '~/repositories/domain/anime.schema.js';
import { TeamMinified, TeamMinifiedSchema } from '~/repositories/domain/team.schema.js';
import TeamRepository from '~/repositories/team.repository.js';



export const AnimeGetEpisodesSchema = z.object({
  player: AnimePlayerSchema,
  player_teams: TeamMinifiedSchema.array(),
  episodes_meta: AnimeEpisodeSchema.array(),
});



export async function AnimeGetEpisodes(anime: AnimeEntity): Promise<z.infer<typeof AnimeGetEpisodesSchema>> {
  const playerTeamsId = new Set<TeamId>();

  anime.player.dubbed.forEach(team => fixNaNVods(team).dubber_ids.forEach(id => playerTeamsId.add(id)));
  anime.player.subbed.forEach(team => fixNaNVods(team).dubber_ids.forEach(id => playerTeamsId.add(id)));

  const playerTeamsResults = await TeamRepository.find({ id: { $in: Array.from(playerTeamsId) } });
  const playerTeams: TeamMinified[] = playerTeamsResults.map(el => TeamMinifiedSchema.parse(el));

  return AnimeGetEpisodesSchema.parse({
    player: anime.player,
    player_teams: playerTeams,
    episodes_meta: anime.episodes_meta,
  } satisfies z.infer<typeof AnimeGetEpisodesSchema>);
}



function fixNaNVods(team: AnimePlayerTeam): AnimePlayerTeam {
  team.vods.forEach(vod => {
    if (isNaN(vod.episode)) vod.episode = 1;
  });

  const set = new Set(team.vods.map(el => el.episode));
  team.vods = Array.from(set).map(ep => team.vods.find(vod => vod.episode === ep)).filter(el => el !== undefined);

  return team;
}