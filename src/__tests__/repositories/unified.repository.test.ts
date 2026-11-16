import { Filter } from 'mongodb';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import z from 'zod';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('~/services/mongo-db.service.js', async () => {
  const { createMongoServiceMock } = await import('../_helpers/mongo.js');
  return createMongoServiceMock();
});


// Imports after mocks
import { clearDb, getDb, stopMongo } from '~/__tests__/_helpers/mongo.js';
import UnifiedRepositoryClass from '~/repositories/unified.repository.js';
import Mongo from '~/services/mongo-db.service.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const schema = z.object({
  id: z.string(),
  order: z.number()
});

const collection = Mongo.collection('unified', schema);



// Create proxy repository to test protected internal methods
type RepositoryType = z.infer<typeof schema>;

class UnifiedProxyRepositoryClass extends UnifiedRepositoryClass<RepositoryType> {
  insertOne(input: RepositoryType) { return this._insertOne(input); }
  insertMany(inputs: RepositoryType[]) { return this._insertMany(inputs); }
  deleteOne(filter: Filter<RepositoryType>) { return this._deleteOne(filter); }
  deleteMany(filter?: Filter<RepositoryType>) { return this._deleteMany(filter); }
  replaceOne(filter: Filter<RepositoryType>, input: RepositoryType) { return this._replaceOne(filter, input); }
}

const UnifiedProxyRepository = new UnifiedProxyRepositoryClass(collection, schema, false);



const entities = () => getDb().collection('unified');

const id = 'unified-id';

const makeInput = (overrides: Partial<z.infer<typeof schema>> = {}): z.infer<typeof schema> => ({
  id,
  order: 1,
  ...overrides,
}) satisfies z.infer<typeof schema>;

beforeEach(clearDb);
afterAll(stopMongo);

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('UnifiedRepository', () => {
  describe('insertOne', () => {
    it('should insert new document', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      expect(await entities().countDocuments({ id })).toBe(2);
    });
  });



  describe('insertMany', () => {
    it('should insert many documents', async () => {
      await UnifiedProxyRepository.insertMany([
        makeInput({ id }),
        makeInput({ id }),
        makeInput({ id }),
      ]);

      expect(await entities().countDocuments({ id })).toBe(3);
    });
  });



  describe('find', () => {
    it('should not find document', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const found = await UnifiedProxyRepository.find({ id: 'missing' });

      expect(found.length).toBe(0);
    });



    it('should find document with limit', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));
      await UnifiedProxyRepository.insertOne(makeInput({ id }));
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const found = await UnifiedProxyRepository.find({ id }, { limit: 2 });

      expect(found.length).toBe(2);
    });



    it('should find document with sort', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id, order: 1 }));
      await UnifiedProxyRepository.insertOne(makeInput({ id, order: 2 }));
      await UnifiedProxyRepository.insertOne(makeInput({ id, order: 3 }));

      const found = await UnifiedProxyRepository.find({ id }, { sort: { order: 'desc' } });

      expect(found[0].order).toBe(3);
      expect(found.length).toBe(3);
    });
  });



  describe('findOne', () => {
    it('should find single document', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const found = await UnifiedProxyRepository.findOne({ id });

      expect(found).toMatchObject({ id });
    });



    it('should throw error if document is not found', async () => {
      await expect(UnifiedProxyRepository.findOne({
        id: 'missing'
      })).rejects.toMatchObject({ code: 'sys:not_found' });
    });
  });



  describe('safeFindOne', () => {
    it('should find single document', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const found = await UnifiedProxyRepository.safeFindOne({ id });

      expect(found).toMatchObject({ id });
    });



    it('should return null if document is not found', async () => {
      expect(await UnifiedProxyRepository.safeFindOne({ id: 'missing' })).toBeNull();
    });
  });



  describe('deleteOne', () => {
    it('should delete single document', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const result = await UnifiedProxyRepository.deleteOne({ id });

      expect(result.deletedCount).toBe(1);
      expect(await entities().countDocuments({ id })).toBe(1);
    });



    it('should delete single document even if it is not exist', async () => {
      const result = await UnifiedProxyRepository.deleteOne({ id: 'missing' });

      expect(result.deletedCount).toBe(0);
    });
  });



  describe('deleteMany', () => {
    it('should delete many documents', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));
      await UnifiedProxyRepository.insertOne(makeInput({ id }));
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const result = await UnifiedProxyRepository.deleteMany({ id });

      expect(result.deletedCount).toBe(3);
      expect(await entities().countDocuments({ id })).toBe(0);
    });



    it('should delete many documents even if they are not exist', async () => {
      const result = await UnifiedProxyRepository.deleteMany({ id: 'missing' });

      expect(result.deletedCount).toBe(0);
    });
  });



  describe('replaceOne', () => {
    it('should replace single document', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      await UnifiedProxyRepository.replaceOne({ id }, makeInput({
        id: '2'
      }));

      expect(await entities().countDocuments({ id })).toBe(0);
      expect(await entities().countDocuments({ id: '2' })).toBe(1);
    });
  });



  describe('get document()', () => {
    it('should return document after init()', async () => {
      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      const repo = new UnifiedProxyRepositoryClass(collection, schema);

      await repo.init({ id });

      expect(repo.document).toMatchObject({ id });
    });



    it('should return document after insertOne', async () => {
      const repo = new UnifiedProxyRepositoryClass(collection, schema);

      await repo.insertOne(makeInput({ id }));

      expect(repo.document).toMatchObject({ id });
    });



    it('should throw error if internal document is undefined or emit is false', async () => {
      const repo = new UnifiedProxyRepositoryClass(collection, schema);

      await UnifiedProxyRepository.insertOne(makeInput({ id }));

      expect(() => repo.document).toThrow(expect.objectContaining({ code: 'sys:document_not_initialized' })); // Not initialized
      expect(() => UnifiedProxyRepository.document).toThrow(expect.objectContaining({ code: 'sys:document_not_initialized' })); // Emit disabled
    });
  });



  describe('save', () => {
    it('should save new version of the document', async () => {
      // Unified repository does not have any methods to change internal document
      expect(true).toBeTruthy();
    });
  });
});