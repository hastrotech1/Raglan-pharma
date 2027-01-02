import type { Storage } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import type { FileHost } from '@/src/mock/store/files';
import type { DocumentContent } from '@/src/services/contracts';
import { BUCKET_ID } from './schema';

/** The parts of Appwrite Storage that the server needs, so tests can stand in for it. */
export type Files = Pick<Storage, 'createFile' | 'getFile' | 'getFileDownload' | 'deleteFile' | 'listFiles'>;

/**
 * Client-file documents for one request. Uploads and removals wait until the record that names them
 * is about to be saved, so an action that is refused or run again leaves no stray files.
 */
export class RequestFiles implements FileHost {
  private added = new Map<string, DocumentContent>();
  private removed: string[] = [];
  private removeAll = false;

  constructor(private files: Files) {}

  async put(id: string, content: DocumentContent) {
    this.added.set(id, content);
  }

  async get(id: string): Promise<DocumentContent | undefined> {
    const file = await this.files.getFile({ bucketId: BUCKET_ID, fileId: appwriteId(id) }).catch(() => null);
    if (!file) return undefined;
    return { name: file.name, type: file.mimeType, data: await this.files.getFileDownload({ bucketId: BUCKET_ID, fileId: appwriteId(id) }) };
  }

  async delete(id: string) {
    this.removed.push(id);
  }

  async clear() {
    this.removeAll = true;
  }

  async beforeSave(): Promise<void> {
    for (const [id, { name, data }] of this.added) await this.files.createFile({ bucketId: BUCKET_ID, fileId: appwriteId(id), file: InputFile.fromBuffer(new Uint8Array(data), name) });
  }

  /** The save was refused, so its uploads belong to nothing. */
  async undo(): Promise<void> {
    await this.deleteAll([...this.added.keys()].map(appwriteId));
  }

  async afterSave(): Promise<void> {
    await this.deleteAll(this.removed.map(appwriteId));
    while (this.removeAll) {
      const { files } = await this.files.listFiles({ bucketId: BUCKET_ID });
      if (files.length === 0) return;
      await this.deleteAll(files.map((f) => f.$id));
    }
  }

  private async deleteAll(fileIds: string[]): Promise<void> {
    for (const fileId of fileIds) await this.files.deleteFile({ bucketId: BUCKET_ID, fileId });
  }
}

/** Document IDs are `doc-` and a UUID. Appwrite allows 36 characters, so only the UUID fits. */
const appwriteId = (id: string) => id.replace(/^doc-/, '');
