/**
 * Domain entity representing a GitHub repository. 
 * Immutable by design - all properties are readonly.
 */
export interface Repository {
  readonly id: string;
  readonly databaseId: number;
  readonly name: string;
  readonly owner: string;
  readonly stars: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly lastCrawledAt: Date;
}