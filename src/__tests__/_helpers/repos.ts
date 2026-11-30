import { vi } from 'vitest';

import AnimeRepository from '~/repositories/anime.repository.js';
import RoleRepository from '~/repositories/role.repository.js';
import TeamRepository from '~/repositories/team.repository.js';
import UserRepository from '~/repositories/user.repository.js';



export const animeExists = () => vi.mocked(AnimeRepository.safeFindOne).mockResolvedValue({} as never);
export const animeMissing = () => vi.mocked(AnimeRepository.safeFindOne).mockResolvedValue(null as never);

export const roleExists = () => vi.mocked(RoleRepository.safeFindOne).mockResolvedValue({} as never);
export const roleMissing = () => vi.mocked(RoleRepository.safeFindOne).mockResolvedValue(null as never);

export const teamExists = () => vi.mocked(TeamRepository.safeFindOne).mockResolvedValue({} as never);
export const teamMissing = () => vi.mocked(TeamRepository.safeFindOne).mockResolvedValue(null as never);

export const userExists = () => vi.mocked(UserRepository.safeFindOne).mockResolvedValue({} as never);
export const userMissing = () => vi.mocked(UserRepository.safeFindOne).mockResolvedValue(null as never);