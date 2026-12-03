BEGIN;
CREATE TYPE "PublicationVisibility" AS ENUM ('PRIVATE', 'PENDING', 'PUBLIC');
ALTER TABLE "tbl_002_publication"
  ADD COLUMN "visibility" "PublicationVisibility" NOT NULL DEFAULT 'PRIVATE',
  ADD COLUMN "reviewRequestId" TEXT,
  ADD COLUMN "publishPhotos" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "requestedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reviewedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reviewedBy" TEXT,
  ADD CONSTRAINT "publication_adult_visibility_check" CHECK ("visibility" = 'PRIVATE' OR "age" >= 18),
  ADD CONSTRAINT "publication_public_review_check" CHECK (
    "visibility" <> 'PUBLIC' OR (
      "reviewedBy" IS NOT NULL AND "reviewedBy" <> "authorId" AND
      "reviewedAt" IS NOT NULL AND "requestedAt" IS NOT NULL AND "reviewRequestId" IS NULL
    )
  );
CREATE INDEX "tbl_002_publication_visibility_createdAt_idx" ON "tbl_002_publication" ("visibility", "createdAt");
COMMIT;
