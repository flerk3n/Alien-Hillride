import { BlobNotFoundError, BlobPreconditionFailedError, get, put } from '@vercel/blob';

export function hasVercelBlob() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN));
}

function scopedPath(pathname) {
  return (process.env.VERCEL_ENV || 'development') + '/' + pathname;
}

export const blobStore = {
  async read(pathname) {
    try {
      const result = await get(scopedPath(pathname), { access: 'private', useCache: false });
      if (!result) return null;
      return { value: await new Response(result.stream).json(), etag: result.blob.etag };
    } catch (error) {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    }
  },
  async write(pathname, value, etag) {
    try {
      await put(scopedPath(pathname), JSON.stringify(value), {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: etag !== null,
        ...(etag === null ? {} : { ifMatch: etag }),
      });
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return false;
      // A create at a known pathname can lose a race to another request.
      if (etag === null && await blobStore.read(pathname)) return false;
      throw error;
    }
  },
};
