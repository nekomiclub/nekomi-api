import { Db, MongoClient } from 'mongodb';
import z from 'zod';



const MIGRATION_NAME = '20261129194232-release-3-1-7';



export const UserSchema = z.object({
  id: z.string(),
  username: z.string(),
  email: z.email(),

  avatar: z.string(),
  cover: z.string(),

  roles: z.string().array(),

  libs: z.object({
    id: z.string(),
    type: z.enum({
      FAVORITE: 'favorite',
      WATCHING: 'watching',
      WATCHED: 'watched',
      DELAYED: 'delayed',
      PLANS: 'plans',
    }),

    anime_ids: z.string().array(),

    is_public: z.boolean(),
    created_at: z.string(),
  }).array(),

  restrictions: z.enum({
    BANNED: 'user:banned',
    UPLOAD_AVATAR: 'user:upload_avatar',
    UPLOAD_COVER: 'user:upload_cover',
    USERNAME_CHANGE: 'user:username_change',
  }).array(),

  sessions: z.object({
    id: z.string(),
    is_limited: z.boolean(),
    expires_at: z.string(),
    created_at: z.string(),
  }).array(),

  /** @deprecated */
  subscriptions: z.string().array(),

  total_viewtime: z.number(),

  view_progress: z.object({
    anime_id: z.string(),
    dubber_id: z.string(),
    episode: z.number(),
    progress: z.number(),
    updated_at: z.string(),
  }).array(),

  /** @deprecated till rework */
  telegram_id: z.number().nullable(),

  /** @deprecated till rework */
  dubber_team_member: z.string().nullable(),

  username_changed_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const TeamSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  about: z.string().nullable(),

  avatar: z.string(),
  cover: z.string(),

  socials: z.object({
    telegram: z.url().optional(),
    instagram: z.url().optional(),
    youtube: z.url().optional(),
    tiktok: z.url().optional(),
  }),

  support: z.object({
    diaka: z.url().optional(),
    monobank: z.url().optional(),
    privatbank: z.url().optional(),
    bymeacoffee: z.url().optional(),
    patreon: z.url().optional(),
  }),

  members: z.array(z.object({
    id: z.string(),
    role: z.enum({
      LEADER: 'leader',
      EDITOR: 'editor',
      MEMBER: 'member',
      PENDING: 'pending',
    }),
    member_since: z.string(),
  })),

  created_at: z.string(),
  updated_at: z.string(),
});

export const AnimeSchema = z.object({
  id: z.string(),
  mal_id: z.number().nullable(),
  imdb_id: z.string().nullable(),

  slug: z.string(),
  hikka_slug: z.string().nullable(),

  posters: z.object({
    small: z.string(),
    medium: z.string(),
    original: z.string(),

    authorId: z.string().nullish(),
    is_hero: z.boolean(),
    pull_hash: z.string(),

    _unprocessedAuthorName: z.string().nullish(),
  }).array(),

  /** @deprecated */
  hero_poster_author: z.string().nullish(),

  year: z.number().nullable(),

  episodes_total: z.number().nullable(),
  episodes_released: z.number().nullable(),

  title_ja: z.string().nullable(),
  title_en: z.string().nullable(),
  title_ua: z.string().nullable(),

  /** @todo rename to synonyms */
  title_synonims: z.string().array(),

  synopsis_en: z.string().nullable(),
  synopsis_ua: z.string().nullable(),

  score: z.number(),
  scored_by: z.number(),

  relations: z.object({
    mal_id: z.number(),
    type: z.string(),
    relation: z.string(),
  }).array(),

  studios: z.object({
    mal_id: z.number(),
    name: z.string(),
  }).array(),

  screenshots: z.object({
    preview: z.string(),
    original: z.string(),
    pull_hash: z.string(),
  }).array(),

  schedule: z.object({
    episode: z.number(),
    airing_at: z.string(),
  }).array(),

  player: z.object({
    dubbed: z.object({
      id: z.string(),
      dubber_ids: z.string().array(),
      dubber_name: z.string(),
      vods: z.object({
        episode: z.number(),

        moonanime_vod: z.string().optional(),
        ashdi_vod: z.string().optional(),
        tortuga_vod: z.string().optional(),
      }).array(),
    }).array(),

    subbed: z.object({
      id: z.string(),
      dubber_ids: z.string().array(),
      dubber_name: z.string(),
      vods: z.object({
        episode: z.number(),

        moonanime_vod: z.string().optional(),
        ashdi_vod: z.string().optional(),
        tortuga_vod: z.string().optional(),
      }).array(),
    }).array(),
  }),

  episodes_meta: z.object({
    episode: z.number(),
    title: z.string(),
    aired: z.string().nullable(),
    score: z.number().nullable(),
    filler: z.boolean(),
    recap: z.boolean(),
  }).array(),

  /** @deprecated */
  ashdi_url: z.string().nullable(),

  genres: z.object({}).array(),
  rating: z.object({}).nullable(),
  status: z.object({}).nullable(),
  season: z.object({}).nullable(),
  type: z.object({}).nullable(),

  content_season: z.number().nullable(),

  updated_at: z.string(),
  created_at: z.string(),

  about_synced_at: z.string().nullable(),
  episodes_synced_at: z.string().nullable(),

  is_DMCA_restricted: z.boolean().optional(),
});



/**
 * =====================================
 * UTILS
 * =====================================
 */
type IDumpArgs = {
  migrationName: string
  collectionName: string
}



const createDumpName = (migrationName: string, collectionName: string) => `${migrationName}__DUMP__${collectionName}`;

async function createMigrationDump(db: Db, args: IDumpArgs) {
  const baseCollection = db.collection(args.collectionName);
  const dumpCollection = await db.createCollection(createDumpName(args.migrationName, args.collectionName));

  await dumpCollection.insertMany(await baseCollection.find({}).toArray());
}



async function revertMigrationDump(db: Db, args: IDumpArgs) {
  const dumpCollection = db.collection(createDumpName(args.migrationName, args.collectionName));

  await db.dropCollection(args.collectionName);

  const baseCollection = await db.createCollection(args.collectionName);
  await baseCollection.insertMany(await dumpCollection.find({}).toArray());

  await db.dropCollection(createDumpName(args.migrationName, args.collectionName));
}

/** ===================================== */



export const up = async (db: Db, client: MongoClient): Promise<void> => {
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      /**
       * =====================================
       * UPDATE users COLLECTION
       * =====================================
       */
      const users = db.collection<z.infer<typeof UserSchema>>('users');

      await createMigrationDump(db, {
        migrationName: MIGRATION_NAME,
        collectionName: users.collectionName,
      });

      // Rewrite user avatar
      await users.updateMany({
        $or: [
          { avatar: 'https://media.nekomi.club/0849e678-43ee-4f72-ae5a-bb9ff9d86c89' },
          { avatar: { $regex: 'https://media.nekomi.club' } }
        ]
      }, {
        $set: {
          avatar: 'https://cdn.nekomi.club/~default/user-avatar.webp'
        }
      }, { session });

      // Rewrite user cover
      await users.updateMany({
        $or: [
          { cover: 'https://media.nekomi.club/efe3322f-69db-4084-b21b-5e139978292c' },
          { cover: { $regex: 'https://media.nekomi.club' } }
        ]
      }, {
        $set: {
          cover: 'https://cdn.nekomi.club/~default/user-cover.webp'
        }
      }, { session });



      /**
       * =====================================
       * UPDATE teams COLLECTION
       * =====================================
       */
      const teams = db.collection<z.infer<typeof TeamSchema>>('teams');

      await createMigrationDump(db, {
        migrationName: MIGRATION_NAME,
        collectionName: teams.collectionName,
      });

      // Rewrite teams avatar
      await teams.updateMany({
        $or: [
          { avatar: 'https://media.nekomi.club/0849e678-43ee-4f72-ae5a-bb9ff9d86c89' },
          { avatar: { $regex: 'https://media.nekomi.club' } }
        ]
      }, {
        $set: {
          avatar: 'https://cdn.nekomi.club/~default/user-avatar.webp'
        }
      }, { session });

      // Rewrite teams cover
      await teams.updateMany({
        $or: [
          { cover: 'https://media.nekomi.club/efe3322f-69db-4084-b21b-5e139978292c' },
          { cover: { $regex: 'https://media.nekomi.club' } }
        ]
      }, {
        $set: {
          cover: 'https://cdn.nekomi.club/~default/team-cover.webp'
        }
      }, { session });



      /**
       * =====================================
       * UPDATE animes COLLECTION
       * =====================================
       */
      const animes = db.collection<z.infer<typeof AnimeSchema>>('animes');

      await createMigrationDump(db, {
        migrationName: MIGRATION_NAME,
        collectionName: animes.collectionName,
      });

      const documents = await animes.find({
        $or: [
          { 'player.dubbed.vods.episode': NaN },
          { 'player.subbed.vods.episode': NaN },
        ]
      }, { session }).toArray();

      for (const i in documents) {
        const document = documents[i];

        document.player.dubbed = fixAnimePlayer(document.player.dubbed);
        document.player.subbed = fixAnimePlayer(document.player.subbed);

        await animes.replaceOne({ _id: document._id }, document, { session });
      }
    });
  } finally {
    await session.endSession();
  }
};



export const down = async (db: Db, client: MongoClient): Promise<void> => {
  await revertMigrationDump(db, {
    migrationName: MIGRATION_NAME,
    collectionName: 'users',
  });

  await revertMigrationDump(db, {
    migrationName: MIGRATION_NAME,
    collectionName: 'teams',
  });

  await revertMigrationDump(db, {
    migrationName: MIGRATION_NAME,
    collectionName: 'animes',
  });
};



type IAnimePlayerTeam = {
  id: string;
  dubber_ids: string[];
  dubber_name: string;
  vods: {
    episode: number;
    moonanime_vod?: string;
    ashdi_vod?: string;
    tortuga_vod?: string;
  }[];
}

function fixAnimePlayer(teams: IAnimePlayerTeam[]): IAnimePlayerTeam[] {
  teams.forEach(team => {
    if (team.vods.some(el => isNaN(el.episode))) {
      const vod = team.vods[0];

      vod.episode = 1;

      team.vods = [vod];
    }
  });

  return teams;
}