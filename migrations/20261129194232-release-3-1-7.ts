import { Db, MongoClient } from 'mongodb';



const MIGRATION_NAME = '20261129194232-release-3-1-7';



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
      await createMigrationDump(db, {
        migrationName: MIGRATION_NAME,
        collectionName: 'users',
      });

      // Rewrite user avatar
      await db.collection('users').updateMany({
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
      await db.collection('users').updateMany({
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
       * UPDATE animes COLLECTION
       * =====================================
       */
      await createMigrationDump(db, {
        migrationName: MIGRATION_NAME,
        collectionName: 'teams',
      });

      // Rewrite teams avatar
      await db.collection('teams').updateMany({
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
      await db.collection('teams').updateMany({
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
      await createMigrationDump(db, {
        migrationName: MIGRATION_NAME,
        collectionName: 'animes',
      });

      const documents = await db.collection('animes').find({
        $or: [
          { 'player.dubbed.vods.episode': NaN },
          { 'player.subbed.vods.episode': NaN },
        ]
      }).toArray();

      for (const i in documents) {
        const document = documents[i];

        document.player.dubbed = fixAnimePlayer(document.player.dubbed);
        document.player.subbed = fixAnimePlayer(document.player.subbed);

        await db.collection('animes').replaceOne({ _id: document._id }, document);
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