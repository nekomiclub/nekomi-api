// In this file you can configure migrate-mongo

import { config as dotenv } from 'dotenv';

dotenv();



const isDocker = !!process.env.DOCKER;



const config = {
  mongodb: {
    url: `mongodb+srv://${process.env['DATABASE_USR']}:${process.env['DATABASE_PWD']}@${process.env['DATABASE_HOST']}`,
    databaseName: process.env['DATABASE_NAME'],

  },

  migrationsDir: `./${isDocker ? 'dist' : 'src'}/__migrations`,
  changelogCollectionName: 'changelog',
  lockCollectionName: 'changelog_lock',
  lockTtl: 0,
  migrationFileExtension: isDocker ? '.js' : '.ts',
  useFileHash: false,
  moduleSystem: 'esm',
};

export default config;