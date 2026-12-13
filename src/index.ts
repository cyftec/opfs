import { type OpfsDrive } from "./types";

export const OPFS_ROOT_FOLDER_NAME = "opfs";

export const OPFS = (function () {
  if (typeof navigator?.storage?.getDirectory !== "function") {
    throw "OPFS is not supported in current browser";
  }

  function _splitPath(
    path: string,
  ): [parentFolderPath: string | undefined, currentFsItemName: string] {
    const sanitizedPathParts = path.split("/").filter(Boolean);
    if (sanitizedPathParts[0] !== OPFS_ROOT_FOLDER_NAME)
      throw `Root folder name should be '${OPFS_ROOT_FOLDER_NAME}', found '${sanitizedPathParts[0]}'`;

    const currentFsItemName = sanitizedPathParts.pop();
    if (!currentFsItemName) throw `Invalid path found '${path}'`;
    const parentPath = sanitizedPathParts.join("/");

    return [parentPath || undefined, currentFsItemName];
  }

  async function _getFolderHandle(
    folderPath: string,
    createPathIfNotExist: boolean,
  ): Promise<FileSystemDirectoryHandle> {
    if (!folderPath) throw `Received empty path`;
    const [parentFolderPath, folderName] = _splitPath(folderPath);

    if (!parentFolderPath) {
      if (folderName === OPFS_ROOT_FOLDER_NAME)
        return await navigator.storage.getDirectory();
      // not reachable, yet put here to prevent failures due to future code change
      // assert: if parentFolderPath is undefined, then folderName must be OPFS_ROOT_FOLDER_NAME
      throw `Invalid path found '${parentFolderPath}'`;
    }

    const parentFolderHandle = await _getFolderHandle(
      parentFolderPath,
      createPathIfNotExist,
    );
    return await parentFolderHandle.getDirectoryHandle(folderName, {
      create: createPathIfNotExist,
    });
  }

  async function _getFileHandle(
    filePath: string,
    createPathIfNotExist: boolean,
  ): Promise<FileSystemFileHandle> {
    const [parentFolderPath, fileName] = _splitPath(filePath);
    if (!parentFolderPath) throw `Invalid path found '${filePath}'`;

    const parentFolderHandle = await _getFolderHandle(
      parentFolderPath,
      createPathIfNotExist,
    );
    return await parentFolderHandle.getFileHandle(fileName, {
      create: createPathIfNotExist,
    });
  }

  const opfsDrive: OpfsDrive = {
    async exist(path: string) {
      const [parentFolderPath, fsItemName] = _splitPath(path);
      if (!parentFolderPath)
        throw `Invalid path requested for existence check '${path}'`;
      const parentFolderHandle = await _getFolderHandle(
        parentFolderPath,
        false,
      );
      for await (const [name] of parentFolderHandle.entries()) {
        if (name === fsItemName) return true;
      }
      return false;
    },
    async delete(path: string): Promise<void> {
      const [parentFolderPath, fsItemName] = _splitPath(path);
      if (!parentFolderPath)
        throw `Invalid path requested for delete '${path}'`;
      const parentFolderHandle = await _getFolderHandle(
        parentFolderPath,
        false,
      );
      await parentFolderHandle.removeEntry(fsItemName, { recursive: true });
    },
    async folder(folderPath: string, createPathIfNotExists: boolean) {
      const folderHandle = await _getFolderHandle(
        folderPath,
        createPathIfNotExists,
      );
      const fileNames: string[] = [];
      const folderNames: string[] = [];

      for await (const [name, fsItemHandle] of folderHandle.entries()) {
        if (fsItemHandle.kind === "directory") folderNames.push(name);
        else fileNames.push(name);
      }

      const aescNameComparison = (a: string, b: string) => a.localeCompare(b);
      fileNames.sort(aescNameComparison);
      folderNames.sort(aescNameComparison);

      return {
        files: fileNames,
        folders: folderNames,
      };
    },
    async file(filePath: string, createPathIfNotExists: boolean) {
      const fileHandle = await _getFileHandle(filePath, createPathIfNotExists);

      return {
        async text() {
          const file = await fileHandle.getFile();
          return await file.text();
        },
        async write(content: string): Promise<void> {
          const writable = await fileHandle.createWritable();
          try {
            await writable.write(content);
          } catch (error) {
            await writable.close();
            throw error;
          }
          await writable.close();
        },
      };
    },
  };

  return opfsDrive;
})();
