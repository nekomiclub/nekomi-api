import { Filter } from 'mongodb';
import z from 'zod';




export type RepositoryGetQueryType<M> = string | Filter<M>
export type RepositoryQueriesType<M> = { $or: Partial<Record<keyof M, string>>[] }



/** Type for object key nesting */
export type NestedKey<T> = {
  [K in keyof T]:
  T[K] extends object
  ? K | `${K & string}.${keyof T[K] & string}`
  : K
}[keyof T];



/** Get value type from nested object path */
export type ValueFromPath<T, P> =
  P extends `${infer K}.${infer R}`
  ? K extends keyof T
  ? R extends keyof T[K]
  ? T[K][R]
  : never
  : never
  : P extends keyof T
  ? T[P]
  : never;



export type KeysRequired<T> = { [K in keyof T]-?: T[K] | undefined };



/** 
 * Copy generic function arguments to type
 * 
 * @example ArgumentTypes<typeof Function>
 */
// eslint-disable-next-line
export type ArgumentTypes<F extends Function> = F extends (...args: infer A) => any ? A : never;



/**
 * Zod parse booleanish values ("false" > false, instead of non-empty string true)
 */
export const zBoolean = z.preprocess((value) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}, z.boolean());



/** Zod iso date */
export const zISO = z.union([z.iso.date(), z.iso.datetime()]);



/** Zod schema for comma separated string arrays */
export const zCommaArray = z.string().transform((s: string) => s.split(',').map((t) => t.trim()).filter(Boolean));
