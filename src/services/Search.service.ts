
import { Index, Meilisearch } from 'meilisearch';
import { Filter, ObjectId } from 'mongodb';

import { isDevelopment, isProduction } from '~/conf.js';
import AnimeRepository from '~/repositories/anime.repository.js';
import AnimeEntity from '~/repositories/domain/anime.schema.js';
import TeamEntity from '~/repositories/domain/team.schema.js';
import UserEntity from '~/repositories/domain/user.schema.js';
import TeamRepository from '~/repositories/team.repository.js';
import UnifiedRepositoryClass from '~/repositories/unified.repository.js';
import UserRepository from '~/repositories/user.repository.js';
import DTS from '~/services/DataTransferService.js';
import { NekoError } from '~/services/ExceptionService.js';
import env from '~/utils/env.js';
import { joinStrings } from '~/utils/utils.js';



class SearchService<T extends object> {
  private index: Index | undefined;

  constructor(
    private repository: UnifiedRepositoryClass<T>,
    private args: {
      indexName: string

      /** Highter order will be ranked higher */
      searchKeys: (keyof T)[]
    }
  ) { }



  /** Create search index */
  async init() {
    if (!env('MEILISEARCH_URI') || !env('MEILISEARCH_API_KEY')) throw new Error('Meilisearch creds are not specified in env');

    const keys = this.args.searchKeys.map(String);

    const client = new Meilisearch({
      host: env('MEILISEARCH_URI')!,
      apiKey: env('MEILISEARCH_API_KEY')!,
    });

    this.index = client.index(joinStrings(isProduction && 'prod', isDevelopment && 'dev', this.args.indexName).replace(/\s/, '_'));

    await this.index.updateSettings({
      searchableAttributes: keys,
      displayedAttributes: ['id'],
      typoTolerance: {
        enabled: true,
        minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 },
      },
    });



    const project = Object.fromEntries(keys.map((k) => [k, 1]));
    const documents = await this.repository.find({}, { project });

    const slim = documents.map((doc) => {
      const out: Record<string, unknown> = { id: doc._id.toHexString() };
      for (const k of keys) out[k] = (doc as any)[k];
      return out;
    });

    // Sent in batches; indexing continues in the background
    this.index.addDocumentsInBatches(slim, 5000, { primaryKey: 'id' });
  }



  /** Fuzzy-search documents */
  async search(query: string, limit = 15): Promise<T[]> {
    if (!this.index) throw new NekoError('sys:document_not_initialized', 'Meilisearch index is not initialized');

    const { hits } = await this.index.search(query, {
      limit,
      matchingStrategy: 'frequency'
    });

    const ids = hits.map(el => new ObjectId(el.id));
    const documents = await this.repository.find({
      _id: { $in: ids },
    } as Filter<T>);

    // Keep meilisearch ranking
    const byId = new Map(documents.map((d) => [d._id.toHexString(), d]));

    return hits
      .map((h) => byId.get(h.id))
      .filter((d): d is NonNullable<typeof d> => d != null)
      .map(DTS.parse);
  }
}



export const TeamSearchService = new SearchService<TeamEntity>(TeamRepository, { indexName: 'TeamSearch', searchKeys: ['slug'] });
export const UserSearchService = new SearchService<UserEntity>(UserRepository, { indexName: 'UserSearch', searchKeys: ['username'] });
export const AnimeSearchService = new SearchService<AnimeEntity>(AnimeRepository, { indexName: 'AnimeSearch', searchKeys: ['title_ua', 'title_en', 'title_ja', 'title_synonims'] });