-- CreateEnum
CREATE TYPE "PublicationTransportMode" AS ENUM ('walking', 'vehicle', 'public-transport', 'unknown');

-- CreateEnum
CREATE TYPE "PublicationPoliceReportAnswer" AS ENUM ('yes', 'no', 'prefer-not-to-say');

-- CreateTable
CREATE TABLE "tbl_002_publication" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "personName" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "height" TEXT,
    "physicalCharacteristics" TEXT,
    "distinguishingMarks" TEXT,
    "lastContactDate" DATE NOT NULL,
    "lastContactTime" TIME(0) NOT NULL,
    "state" CHAR(2) NOT NULL,
    "city" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "clothing" TEXT,
    "circumstances" TEXT,
    "likelyTransport" "PublicationTransportMode",
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tbl_002_publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tbl_003_publication_private_details" (
    "publicationId" TEXT NOT NULL,
    "lastKnownAddress" TEXT,
    "healthConditions" TEXT,
    "healthConditionsPreferNotToSay" BOOLEAN NOT NULL DEFAULT false,
    "continuousMedication" TEXT,
    "continuousMedicationPreferNotToSay" BOOLEAN NOT NULL DEFAULT false,
    "mobilityDifficulty" TEXT,
    "mobilityDifficultyPreferNotToSay" BOOLEAN NOT NULL DEFAULT false,
    "memoryOrDisorientation" TEXT,
    "memoryOrDisorientationPreferNotToSay" BOOLEAN NOT NULL DEFAULT false,
    "disappearanceHistory" TEXT,
    "disappearanceHistoryPreferNotToSay" BOOLEAN NOT NULL DEFAULT false,
    "otherRelevantInformation" TEXT,
    "otherRelevantInformationPreferNotToSay" BOOLEAN NOT NULL DEFAULT false,
    "informantName" TEXT,
    "relationship" TEXT,
    "contactPhone" TEXT,
    "hasPoliceReport" "PublicationPoliceReportAnswer",
    "policeReportNumber" TEXT,
    "responsibilityConfirmed" BOOLEAN NOT NULL,
    "legalGuardianConsent" BOOLEAN,
    "legalGuardianConsentAt" TIMESTAMPTZ(3),
    "legalGuardianConsentIp" TEXT,

    CONSTRAINT "tbl_003_publication_private_details_pkey" PRIMARY KEY ("publicationId")
);

-- CreateIndex
CREATE INDEX "tbl_002_publication_authorId_idx" ON "tbl_002_publication"("authorId");

-- AddForeignKey
ALTER TABLE "tbl_002_publication" ADD CONSTRAINT "tbl_002_publication_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tbl_003_publication_private_details" ADD CONSTRAINT "tbl_003_publication_private_details_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "tbl_002_publication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
