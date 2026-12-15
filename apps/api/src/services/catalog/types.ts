export type ConfirmCatalogEntryRequest = {
  name?: string;
  isStaple?: boolean;
};

export type ResolveCatalogGroupRequest = {
  targetId: string;
  sourceIds: string[];
  name: string;
  acceptPicnicConflict: boolean;
};

export type CatalogBackfillResult = {
  linkedCount: number;
  pendingCount: number;
};
