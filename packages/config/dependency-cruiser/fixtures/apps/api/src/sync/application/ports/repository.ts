export interface ListEntryRepository {
  findEntriesForUpdate(userId: string): Promise<unknown[]>;
}
