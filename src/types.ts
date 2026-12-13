export type FolderContent = {
  files: string[];
  folders: string[];
};

export type OpfsDrive = {
  readonly exist: (path: string) => Promise<boolean>;
  readonly delete: (path: string, throwIfNotExist: boolean) => Promise<void>;
  readonly folder: (
    folderPath: string,
    createPathIfNotExists: boolean,
  ) => Promise<FolderContent>;
  readonly file: (
    filePath: string,
    createPathIfNotExists: boolean,
  ) => Promise<{
    readonly text: () => Promise<string>;
    readonly write: (
      content: string,
      overwrite: boolean, // create file if not exists & force overwrite file
    ) => Promise<void>;
  }>;
};
