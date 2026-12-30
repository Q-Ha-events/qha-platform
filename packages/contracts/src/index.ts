import type { components, operations } from './schema.ts';

export type { components, operations, paths } from './schema.ts';

type Schemas = components['schemas'];
export type Event = Schemas['Event'];
export type EventSummary = Schemas['EventSummary'];
export type EventDetail = Schemas['EventDetail'];
export type EventPage = Schemas['EventPage'];
export type ApiError = Schemas['Error'];
export type SearchEventsQuery = NonNullable<operations['searchEvents']['parameters']['query']>;
