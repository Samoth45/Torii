// Pure business logic shared by the browser and the server (ADR-027).
export const packageName = '@torii/domain';

export { isSameSeason, nextSeason, previousSeason, seasonAt } from './season.js';
export type { AnimeSeason } from './season.js';
