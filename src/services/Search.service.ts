import Fuse from 'fuse.js';
import { Filter, ObjectId } from 'mongodb';

import AnimeRepository from '~/repositories/anime.repository.js';
import AnimeEntity from '~/repositories/domain/anime.schema.js';
import TeamEntity from '~/repositories/domain/team.schema.js';
import UserEntity from '~/repositories/domain/user.schema.js';
import TeamRepository from '~/repositories/team.repository.js';
import UnifiedRepositoryClass from '~/repositories/unified.repository.js';
import UserRepository from '~/repositories/user.repository.js';
import DTS from '~/services/DataTransferService.js';
import { trimString } from '~/utils/utils.js';



type ISearchSlim = {
  /** Index key */
  i: string,

  /** Search values */
  q: string[]
}



const sanitizeSearchValue = (input: string) => trimString(input).toLowerCase();



class SearchService<T extends object> {
  private fuse: Fuse<ISearchSlim> | undefined;



  constructor(
    private repository: UnifiedRepositoryClass<T>,
    private args: {
      searchKeys: (keyof T)[]
    }
  ) { }



  /** Create search index */
  async init() {
    const documents = await this.repository.find({}, {
      project: Object.fromEntries(this.args.searchKeys.map(k => [k, 1]))
    });

    const slim: ISearchSlim[] = [];

    // Create slim data object from documents
    documents.forEach(doc => {
      const q = new Set<string>();

      this.args.searchKeys.forEach(key => {
        const value = (doc as any)[key];

        if (Array.isArray(value)) value.forEach(el => q.add(sanitizeSearchValue(el)));
        else if (typeof value === 'string') q.add(sanitizeSearchValue(value));
      });

      slim.push({
        i: doc._id.toHexString(),
        q: Array.from(q)
      });
    });


    const index = Fuse.createIndex(['q'], slim);

    this.fuse = new Fuse(slim, {
      keys: ['q'],
      threshold: 0.2,
      location: 0,
      distance: 50,
      minMatchCharLength: 2,
      includeScore: false,
      shouldSort: true,
      isCaseSensitive: true,
      ignoreFieldNorm: true,
      useExtendedSearch: false
    }, index);
  }



  /** Fuzzy-search documents */
  async search(query: string, limit = 10): Promise<T[]> {
    if (!this.fuse || query.length < 2) return [];

    const results = this.fuse.search(query, { limit });

    const hits = await this.repository.find({
      _id: { $in: results.map(el => new ObjectId(el.item.i)) } as Filter<T>,
    }, { limit });

    // Restore Fuse's ranking
    return results
      .map(res => hits.find(hit => hit._id.toHexString() === res.item.i))
      .filter(Boolean)
      .map(DTS.parse);
  }
}



export const TeamSearchService = new SearchService<TeamEntity>(TeamRepository, { searchKeys: ['slug'] });
export const UserSearchService = new SearchService<UserEntity>(UserRepository, { searchKeys: ['username'] });
export const AnimeSearchService = new SearchService<AnimeEntity>(AnimeRepository, { searchKeys: ['title_en', 'title_ja', 'title_ua', 'title_synonims'] });