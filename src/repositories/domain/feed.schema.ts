import z from 'zod';

/* --------------------- */
/* Base schema           */
/* --------------------- */

export const FeedSchema = z.object({
  anime_id: z.string(),
  cover_url: z.url(),
  video_url: z.url(),
  logo_url: z.url().optional(),
});

/* --------------------- */
/* DTS                   */
/* --------------------- */

export const FeedHydratedSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  synopsis: z.string().nullish(),
  episodes_total: z.number().optional(),
  type: z.string().optional(),
  genres: z.string().array(),

  poster: z.url(),
  cover: z.url(),
  video: z.url(),
  logo: z.url().optional(),
  screenshots: z.url().array(),
}).openapi('FeedHydrated');

/* --------------------- */
/* Repository schemas    */
/* --------------------- */

export const CreateFeedSchema = FeedSchema.pick({
  anime_id: true,
  cover_url: true,
  video_url: true,
  logo_url: true
});

/* --------------------- */
/* Inferred types        */
/* --------------------- */

export type FeedEntity = z.infer<typeof FeedSchema>

export type FeedHydrated = z.infer<typeof FeedHydratedSchema>

export type ICreateFeedEntityPayload = z.infer<typeof CreateFeedSchema>