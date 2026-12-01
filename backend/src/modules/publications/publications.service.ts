import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { CreatePublicationInput } from './publications.schema';

const transportModes = {
  walking: 'WALKING',
  vehicle: 'VEHICLE',
  'public-transport': 'PUBLIC_TRANSPORT',
  unknown: 'UNKNOWN',
} as const;

const policeReportAnswers = {
  yes: 'YES',
  no: 'NO',
  'prefer-not-to-say': 'PREFER_NOT_TO_SAY',
} as const;

export class PublicationAuthorMissingError extends Error {}

export async function createPublication(input: CreatePublicationInput & { authorId: string }) {
  const { authorId, privateDetails, lastContactDate, lastContactTime, likelyTransport, ...fields } = input;
  const time = lastContactTime.length === 5 ? `${lastContactTime}:00` : lastContactTime;

  try {
    return await prisma.publication.create({
      data: {
        ...fields,
        author: { connect: { id: authorId } },
        lastContactDate: new Date(`${lastContactDate}T00:00:00Z`),
        lastContactTime: new Date(`1970-01-01T${time}Z`),
        likelyTransport: likelyTransport && transportModes[likelyTransport],
        privateDetails: privateDetails ? {
          create: {
            ...privateDetails,
            hasPoliceReport: privateDetails.hasPoliceReport && policeReportAnswers[privateDetails.hasPoliceReport],
          },
        } : undefined,
      },
      select: {
        id: true, personName: true, age: true, height: true,
        physicalCharacteristics: true, distinguishingMarks: true,
        lastContactDate: true, lastContactTime: true, state: true,
        city: true, neighborhood: true, clothing: true,
        circumstances: true, likelyTransport: true, createdAt: true,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new PublicationAuthorMissingError();
    }
    throw error;
  }
}
