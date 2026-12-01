import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

describe("stockage Vercel Blob", () => {
  const previous = process.env.BLOB_READ_WRITE_TOKEN;
  before(() => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_AbCd1234_secret";
  });
  after(() => {
    if (previous === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = previous;
  });

  it("n'accepte que les fichiers de notre magasin", async () => {
    const { isOwnBlobUrl } = await import("../src/lib/blob.js");
    assert.equal(isOwnBlobUrl("https://abcd1234.public.blob.vercel-storage.com/media/images/a-x1.jpg"), true);
    assert.equal(isOwnBlobUrl("https://other99.public.blob.vercel-storage.com/media/images/a.jpg"), false);
    assert.equal(isOwnBlobUrl("http://abcd1234.public.blob.vercel-storage.com/a.jpg"), false);
    assert.equal(isOwnBlobUrl("https://abcd1234.public.blob.vercel-storage.com.evil.test/a.jpg"), false);
    assert.equal(isOwnBlobUrl("/uploads/images/a.jpg"), false);
  });
});
