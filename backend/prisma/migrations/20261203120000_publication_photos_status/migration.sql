BEGIN;

CREATE TYPE "PublicationStatus" AS ENUM ('OPEN', 'LOCATED', 'CLOSED');

ALTER TABLE "tbl_002_publication"
    ADD COLUMN "status" "PublicationStatus" NOT NULL DEFAULT 'OPEN';

CREATE INDEX "tbl_002_publication_authorId_status_idx"
    ON "tbl_002_publication"("authorId", "status");

CREATE TABLE "tbl_004_publication_photo" (
    "publicationId" TEXT NOT NULL,
    "position" INTEGER NOT NULL CHECK ("position" BETWEEN 0 AND 2),
    "content" BYTEA NOT NULL CHECK (octet_length("content") BETWEEN 1 AND 5242880),
    CONSTRAINT "tbl_004_publication_photo_pkey" PRIMARY KEY ("publicationId", "position"),
    CONSTRAINT "tbl_004_publication_photo_publicationId_fkey"
        FOREIGN KEY ("publicationId") REFERENCES "tbl_002_publication"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
