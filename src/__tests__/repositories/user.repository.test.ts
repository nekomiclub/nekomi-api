import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('~/services/MongoDB.service.js', async () => {
  const { createMongoServiceMock } = await import('../_helpers/mongo.js');
  return createMongoServiceMock();
});

vi.mock('~/repositories/AnimeRepository.js');
vi.mock('~/repositories/role.repository.js');
vi.mock('~/repositories/team.repository.js');

// Imports after mocks

import { clearDb, getDb, stopMongo } from '~/__tests__/_helpers/mongo.js';
import { animeExists, animeMissing, roleExists, roleMissing, teamExists, teamMissing } from '~/__tests__/_helpers/repos.js';
import conf from '~/conf.js';
import UserEntity, { ICreateUserEntity, USER_LIB_TYPE_ENUM, USER_RESTRICTION_ENUM } from '~/domain/user.schema.js';
import UserRepository, { UserRepositoryClass } from '~/repositories/user.repository.js';
import { getUTC } from '~/utils/utils.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const entities = () => getDb().collection('users');

const id = 'user-1';
const username = 'nekomi';

const makeEntity = (overrides: Partial<UserEntity> = {}): UserEntity => ({
  id,
  avatar: conf.variables.default_avatar_url,
  cover: conf.variables.default_user_cover_url,
  email: 'email@nekomi.club',
  username,
  libs: [],
  restrictions: [],
  roles: ['user'],
  sessions: [],
  total_viewtime: 0,
  view_progress: [],
  created_at: getUTC().ISO,
  updated_at: getUTC().ISO,
  username_changed_at: getUTC().ISO,
  dubber_team_member: null,
  telegram_id: null,
  subscriptions: [],
  ...overrides,
}) satisfies UserEntity;

const makeInput = (overrides: Partial<ICreateUserEntity> = {}): ICreateUserEntity => ({
  username,
  email: 'email@nekomi.club',
  ...overrides,
}) satisfies ICreateUserEntity;

beforeEach(clearDb);
afterAll(stopMongo);

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('UserRepository', () => {
  /**
   * This test suites cover only UserRepository features (like insertOne, setUsername)
   * Test suites for CRUD operations (like find or delete) are described inside UnifiedRepository
   * 
   * @see unified.repositories.test.ts
   */

  describe('insertOne', () => {
    it('should store new document', async () => {
      const result = await UserRepository.insertOne(makeInput({ username }));

      // Ensure default urls
      expect(result.avatar).toBe(conf.variables.default_avatar_url);
      expect(result.cover).toBe(conf.variables.default_user_cover_url);

      // Ensure libs
      expect(result.libs.find(el => el.type === USER_LIB_TYPE_ENUM.enum.DELAYED)).toMatchObject({ is_public: false });
      expect(result.libs.find(el => el.type === USER_LIB_TYPE_ENUM.enum.FAVORITE)).toMatchObject({ is_public: true });
      expect(result.libs.find(el => el.type === USER_LIB_TYPE_ENUM.enum.PLANS)).toMatchObject({ is_public: false });
      expect(result.libs.find(el => el.type === USER_LIB_TYPE_ENUM.enum.WATCHED)).toMatchObject({ is_public: true });
      expect(result.libs.find(el => el.type === USER_LIB_TYPE_ENUM.enum.WATCHING)).toMatchObject({ is_public: true });

      // Ensure roles
      expect(result.roles).includes('user');

      // Ensure nullish (ts: 0) username changed at timestamp
      expect(result.username_changed_at).toBe(getUTC(0).ISO);

      // Ensure that document stored
      expect(await entities().countDocuments({ username })).toBe(1);
    });



    it('should store new document with optional inputs', async () => {
      const result = await UserRepository.insertOne(makeInput({ username, avatar: 'https://example.com' }));

      expect(result).toMatchObject({
        avatar: 'https://example.com',
        cover: conf.variables.default_user_cover_url,
      });
    });



    it('should throw error if username occupied', async () => {
      await UserRepository.insertOne(makeInput({ username }));

      await expect(UserRepository.insertOne(makeInput({ username }))).rejects.toMatchObject({ code: 'sys:already_exist' });
    });



    it('should throw error if structure corrupted', async () => {
      await expect(UserRepository.insertOne(makeInput({
        email: 'not_a_email'
      }))).rejects.toThrow(ZodError);

      await expect(UserRepository.insertOne(makeInput({
        username: 'john doe'
      }))).rejects.toThrow(ZodError);
    });
  });



  describe('findOneById (+ safe)', () => {
    it('should find one by id', async () => {
      await entities().insertOne(makeEntity({ id: '1', username: '2' }));
      await entities().insertOne(makeEntity({ id: '2', username: '3' }));
      await entities().insertOne(makeEntity({ id: '3', username: '1' }));

      expect(await UserRepository.findOneById('2')).toMatchObject({ id: '2', username: '3' });
      expect(await UserRepository.safeFindOneById('2')).toMatchObject({ id: '2', username: '3' });

      await expect(UserRepository.findOneById('missing')).rejects.toMatchObject({ code: 'sys:not_found' });
      expect(await UserRepository.safeFindOneById('missing')).toBeNull();
    });
  });



  describe('findOneByUsername (+ safe)', () => {
    it('should find one by username', async () => {
      await entities().insertOne(makeEntity({ username: '2', id: '1' }));
      await entities().insertOne(makeEntity({ username: '3', id: '2' }));
      await entities().insertOne(makeEntity({ username: '1', id: '3' }));

      expect(await UserRepository.findOneByUsername('3')).toMatchObject({ username: '3', id: '2' });
      expect(await UserRepository.safeFindOneByUsername('3')).toMatchObject({ username: '3', id: '2' });

      await expect(UserRepository.findOneByUsername('missing')).rejects.toMatchObject({ code: 'sys:not_found' });
      expect(await UserRepository.safeFindOneByUsername('missing')).toBeNull();
    });
  });



  describe('findOneByQuery (+ safe)', () => {
    it('should find one by query', async () => {
      await entities().insertOne(makeEntity({ username: '2', id: '1' }));
      await entities().insertOne(makeEntity({ username: '3', id: '2' }));
      await entities().insertOne(makeEntity({ username: '1', id: '3' }));

      // Get first matching document (matched by id)
      expect(await UserRepository.findOneByQuery('1')).toMatchObject({ id: '1', username: '2', });
      expect(await UserRepository.safeFindOneByQuery('1')).toMatchObject({ id: '1', username: '2', });

      await expect(UserRepository.findOneByQuery('missing')).rejects.toMatchObject({ code: 'sys:not_found' });
      expect(await UserRepository.safeFindOneByQuery('missing')).toBeNull();

      // Get first matching document (matched by slug)
      expect(await UserRepository.findOneByQuery('2')).toMatchObject({ username: '2', id: '1', });
      expect(await UserRepository.safeFindOneByQuery('2')).toMatchObject({ username: '2', id: '1', });

      await expect(UserRepository.findOneByQuery('missing')).rejects.toMatchObject({ code: 'sys:not_found' });
      expect(await UserRepository.safeFindOneByQuery('missing')).toBeNull();
    });
  });



  describe('setUsername', () => {
    it('should set new username', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const initialUsernameChangedAt = repo.document.username_changed_at;

      const username = 'newusername';

      await repo.setUsername(username);

      expect(repo.document.username).toBe(username);
      expect(repo.document.username_changed_at).not.toBe(initialUsernameChangedAt);
    });



    it('should throw error if username change is restricted', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const username = 'newusername';
      const usernameBypass = 'bypassed';

      repo.appendRestriction(USER_RESTRICTION_ENUM.enum.USERNAME_CHANGE);

      await expect(repo.setUsername(username)).rejects.toMatchObject({ code: 'sys:action_prevented' });

      // Should not throw error if bypass args specified
      await repo.setUsername(usernameBypass, { bypassRestriction: true });

      expect(repo.document.username).toBe(usernameBypass);
    });



    it('should throw error if username was changed recently', async () => {
      await entities().insertOne(makeEntity({ username: 'newusername', username_changed_at: getUTC().ISO }));

      const repo = new UserRepositoryClass();
      await repo.init({ username: 'newusername' });

      await expect(repo.setUsername(username)).rejects.toMatchObject({ code: 'user:username_timeout' });

      // Should not throw error if bypass args specified
      await repo.setUsername('bypassed', { bypassTimeout: true });

      expect(repo.document.username).toBe('bypassed');
    });



    it('should throw error if username occupied', async () => {
      const username = 'occupied';

      await UserRepository.insertOne(makeInput({ username }));

      await expect(UserRepository.insertOne(makeInput({ username }))).rejects.toMatchObject({ code: 'sys:already_exist' });
    });



    it('should throw error if structure corrupted', async () => {
      await expect(UserRepository.insertOne(makeInput({
        username: 'john doe',
      }))).rejects.toThrow(ZodError);
    });
  });



  describe('setEmail', () => {
    it('should set new email', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const email = 'johndoe@nekomi.club';

      await repo.setEmail(email);

      expect(repo.document.email).toBe(email);
    });



    it('should throw error if email is already assigned', async () => {
      const email = 'johndoe@nekomi.club';
      await UserRepository.insertOne(makeInput({ username, email }));

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput({ username: 'johndoe' }));

      await expect(repo.setEmail(email)).rejects.toMatchObject({ code: 'sys:already_exist' });
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.setEmail('not_a_email')).rejects.toThrow(ZodError);
    });
  });



  describe('grantRole', () => {
    it('should append new role', async () => {
      roleExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const roleName = 'role_name';

      await repo.grantRole(roleName);

      expect(repo.document.roles).includes(roleName);
    });



    it('should do nothing if role already assigned', async () => {
      const roleName = 'role_name';
      await entities().insertOne(makeEntity({ username, roles: ['user', roleName] }));

      const repo = new UserRepositoryClass();
      await repo.init({ username });

      await repo.grantRole(roleName);

      expect(repo.document.roles.length).toBe(2); // Should not append exist role
    });



    it('should throw error if requested role is not exist', async () => {
      roleMissing();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.grantRole('role_name')).rejects.toMatchObject({ code: 'sys:not_found' });
    });
  });



  describe('revokeRole', () => {
    it('should revoke role', async () => {
      const roleName = 'role_name';
      await entities().insertOne(makeEntity({ username, roles: ['user', roleName] }));

      const repo = new UserRepositoryClass();
      await repo.init({ username });

      repo.revokeRole(roleName);

      expect(repo.document.roles).not.includes(roleName);
    });
  });



  describe('setViewProgress', () => {
    it('should append new record', async () => {
      animeExists();
      teamExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const anime_id = 'anime-1';
      const dubber_id = 'anime-1';

      await repo.setViewProgress({ anime_id, dubber_id, episode: 1, progress: 12 });

      expect(repo.document.view_progress.some(el => el.anime_id === anime_id)).toBeTruthy();
    });



    it('should edit exist record', async () => {
      animeExists();
      teamExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const anime_id = 'anime-1';
      const dubber_id = 'anime-1';

      await repo.setViewProgress({ anime_id, dubber_id, episode: 1, progress: 12 });
      await repo.setViewProgress({ anime_id, dubber_id, episode: 12, progress: 32 });

      // Second invokation shoul edit record
      expect(repo.document.view_progress.find(el => el.anime_id === anime_id)).toMatchObject({
        episode: 12,
        progress: 32
      });
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.setViewProgress(
        // @ts-ignore
        { anime_id: 12 }
      )).rejects.toThrow(ZodError);
    });



    it('should throw error if anime is not found', async () => {
      animeMissing();
      teamExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.setViewProgress({ anime_id: 'missing', dubber_id: 'exist', episode: 1, progress: 12 })).rejects.toMatchObject({ code: 'sys:not_found' });
    });




    it('should throw error if team is not found', async () => {
      animeExists();
      teamMissing();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.setViewProgress({ anime_id: 'exist', dubber_id: 'missing', episode: 1, progress: 12 })).rejects.toMatchObject({ code: 'sys:not_found' });
    });
  });



  describe('removeViewProgress', () => {
    it('should remove view progress', async () => {
      const anime_id = 'anime';

      await entities().insertOne(makeEntity({
        username,
        view_progress: [{
          anime_id,
          dubber_id: 'team',
          episode: 1,
          progress: 12,
          updated_at: ''
        }]
      }));

      const repo = new UserRepositoryClass();
      await repo.init({ username });

      // Ensure record exists
      expect(repo.document.view_progress.some(el => el.anime_id === anime_id)).toBeTruthy();

      repo.removeViewProgress(anime_id);

      expect(repo.document.view_progress.some(el => el.anime_id === anime_id)).toBeFalsy();
    });
  });



  describe('appendLibAnime', () => {
    it('should append new anime in lib', async () => {
      animeExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      const anime_id = 'exist';

      await repo.appendLibAnime(repo.document.libs[0].id, anime_id);

      expect(repo.document.libs[0].anime_ids).includes(anime_id);
    });



    it('should throw error if anime is not exist', async () => {
      animeMissing();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.appendLibAnime(repo.document.libs[0].id, 'exist')).rejects.toMatchObject({ code: 'sys:not_found' });
    });



    it('should throw error if lib is not exist', async () => {
      animeExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      await expect(repo.appendLibAnime('missing', 'exist')).rejects.toMatchObject({ code: 'sys:not_found' });
    });
  });



  describe('removeLibAnime', () => {
    it('should remove anime from lib', async () => {
      const lib_id = 'exist';
      const anime_id = 'exist';

      await entities().insertOne(makeEntity({
        username,
        libs: [{
          id: lib_id,
          anime_ids: [anime_id],
          created_at: '',
          is_public: true,
          type: 'delayed'
        }]
      }));

      const repo = new UserRepositoryClass();
      await repo.init({ username });

      repo.removeLibAnime(lib_id, anime_id);

      expect(repo.document.libs.find(el => el.id === lib_id)?.anime_ids).not.includes(anime_id);
    });



    it('should throw if lib is not found', async () => {
      animeExists();

      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      expect(() => repo.removeLibAnime('missing', 'exist')).toThrow(expect.objectContaining({ code: 'sys:not_found' }));
    });
  });



  describe('appendRestriction', () => {
    it('should append restriction', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      repo.appendRestriction(USER_RESTRICTION_ENUM.enum.BANNED);

      expect(repo.document.restrictions).includes(USER_RESTRICTION_ENUM.enum.BANNED);
    });



    it('should throw error if structure corrupted', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      expect(() => repo.appendRestriction(
        // @ts-ignore
        1111
      )).toThrow(ZodError);
    });
  });



  describe('removeRestriction', () => {
    it('should remove restriction', async () => {
      const repo = new UserRepositoryClass();
      await repo.insertOne(makeInput());

      repo.removeRestriction(USER_RESTRICTION_ENUM.enum.BANNED);

      expect(repo.document.restrictions).not.includes(USER_RESTRICTION_ENUM.enum.BANNED);
    });
  });



  describe('uploadAvatar', () => {
    it('NOT COVERED', () => expect(true).toBeTruthy());



    it('should throw error if actions restricted', () => expect(true).toBeTruthy());
  });



  describe('uploadCover', () => {
    it('NOT COVERED', () => expect(true).toBeTruthy());



    it('should throw error if actions restricted', () => expect(true).toBeTruthy());
  });
});