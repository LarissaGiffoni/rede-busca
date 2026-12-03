import { randomUUID } from 'node:crypto';
import { Prisma, type PublicationStatus, type PublicationTransportMode } from '@prisma/client';
import { prisma } from '../../config/prisma';
import {
  DEMO_PUBLICATIONS,
  isDemoFeedEnabled,
  type PublicPublication,
  type PublicTransportMode,
  type PublicationVisibility,
} from './publications.demo';
import type { CreatePublicationInput, PublicationListQuery } from './publications.schema';

const transportModes = {
  walking: 'WALKING',
  vehicle: 'VEHICLE',
  'public-transport': 'PUBLIC_TRANSPORT',
  unknown: 'UNKNOWN',
} as const;

const transportModeToPublic: Record<PublicationTransportMode, PublicTransportMode> = {
  WALKING: 'walking',
  VEHICLE: 'vehicle',
  PUBLIC_TRANSPORT: 'public-transport',
  UNKNOWN: 'unknown',
};

const policeReportAnswers = {
  yes: 'YES',
  no: 'NO',
  'prefer-not-to-say': 'PREFER_NOT_TO_SAY',
} as const;

export const PUBLICATION_PUBLIC_SELECT = {
  id: true,
  personName: true,
  age: true,
  height: true,
  physicalCharacteristics: true,
  distinguishingMarks: true,
  lastContactDate: true,
  lastContactTime: true,
  state: true,
  city: true,
  neighborhood: true,
  clothing: true,
  circumstances: true,
  likelyTransport: true,
  status: true,
  createdAt: true,
} as const;

const PUBLICATION_WITH_PHOTOS_SELECT = {
  ...PUBLICATION_PUBLIC_SELECT,
  visibility: true,
  publishPhotos: true,
  photos: { select: { position: true }, orderBy: { position: 'asc' } },
} satisfies Prisma.PublicationSelect;

const APPROVED_SELECT = {
  id: true, personName: true, age: true, lastContactDate: true, state: true, city: true,
  status: true, createdAt: true, publishPhotos: true,
  photos: PUBLICATION_WITH_PHOTOS_SELECT.photos,
} satisfies Prisma.PublicationSelect;

const approvedWhere = { visibility: 'PUBLIC', age: { gte: 18 } } satisfies Prisma.PublicationWhereInput;
const pendingWhere = { visibility: 'PENDING', age: { gte: 18 } } satisfies Prisma.PublicationWhereInput;

async function isReviewer(id?: string): Promise<boolean> {
  const configuredIds = process.env.PUBLICATION_REVIEWER_IDS?.split(',').map(value => value.trim());
  if (!id || !configuredIds?.includes(id)) return false;
  const account = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  return account !== null;
}

function toApprovedDTO(row: Prisma.PublicationGetPayload<{ select: typeof APPROVED_SELECT }>,
  visibility: 'PUBLIC_APPROVED' | 'IN_REVIEW' = 'PUBLIC_APPROVED'): PublicPublication {
  const photoUrls = row.publishPhotos ? row.photos.map(({ position }) =>
    `/api/publications/${row.id}/photos/${position}`) : [];
  return {
    id: row.id, personName: row.personName, age: row.age, lastContactDate: formatDateOnly(row.lastContactDate),
    lastContactTime: '', state: row.state.trim(), city: row.city, status: row.status,
    createdAt: formatIsoDateTime(row.createdAt), visibility, isOwner: false,
    height: null, physicalCharacteristics: null, distinguishingMarks: null, neighborhood: '',
    clothing: null, circumstances: null, likelyTransport: null, photoUrl: photoUrls[0] ?? null, photoUrls,
  };
}

type SelectedPublicationRow = Prisma.PublicationGetPayload<{
  select: typeof PUBLICATION_WITH_PHOTOS_SELECT;
}>;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface PublicationListResult {
  publications: PublicPublication[];
  pagination: PaginationMeta;
  meta: {
    mode: 'demo' | 'owner-only' | 'public' | 'review';
    demoAvailable?: boolean;
    canReview?: boolean;
    availableStates: string[];
    availableCities: string[];
  };
}

export class PublicationAuthorMissingError extends Error {}
export class PublicationNotFoundError extends Error {}
export class PublicationAuthenticationRequiredError extends Error {}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatDateOnly(value: Date | string): string {
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function formatTimeOnly(value: Date | string): string {
  if (typeof value === 'string') {
    const timePart = value.includes('T') ? value.split('T')[1] : value;
    return timePart.slice(0, 5);
  }
  return value.toISOString().slice(11, 16);
}

function formatIsoDateTime(value: Date | string): string {
  if (typeof value === 'string') return value;
  return value.toISOString();
}

function toPublicPublicationDTO(
  row: SelectedPublicationRow,
  options: { isOwner: boolean; visibility: PublicationVisibility },
): PublicPublication {
  const photoUrls = row.photos.map(({ position }) => `/api/publications/${row.id}/photos/${position}`);
  return {
    id: row.id,
    personName: row.personName,
    age: row.age,
    height: row.height ?? null,
    physicalCharacteristics: row.physicalCharacteristics ?? null,
    distinguishingMarks: row.distinguishingMarks ?? null,
    lastContactDate: formatDateOnly(row.lastContactDate),
    lastContactTime: formatTimeOnly(row.lastContactTime),
    state: row.state.trim(),
    city: row.city,
    neighborhood: row.neighborhood,
    clothing: row.clothing ?? null,
    circumstances: row.circumstances ?? null,
    likelyTransport: row.likelyTransport ? transportModeToPublic[row.likelyTransport] : null,
    status: row.status,
    visibility: options.visibility,
    isOwner: options.isOwner,
    photoUrl: photoUrls[0] ?? null,
    photoUrls,
    moderation: row.visibility,
    createdAt: formatIsoDateTime(row.createdAt),
  };
}

function buildPagination(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasMore: page < totalPages,
  };
}

function buildPublicationWhere(
  query: PublicationListQuery,
  scope: Prisma.PublicationWhereInput,
): Prisma.PublicationWhereInput {
  const conditions: Prisma.PublicationWhereInput[] = [scope];

  if (query.status) conditions.push({ status: query.status });

  if (query.state) {
    conditions.push({ state: query.state });
  }

  if (query.city) {
    conditions.push({ city: { contains: query.city, mode: 'insensitive' } });
  }

  if (query.search) {
    conditions.push({
      OR: [
        { personName: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
        { state: { contains: query.search, mode: 'insensitive' } },
      ],
    });
  }

  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

function extractLocationFacets(publications: ReadonlyArray<PublicPublication>, selectedState?: string) {
  const states = Array.from(new Set(publications.map((item) => item.state))).sort();
  const cities = Array.from(
    new Set(
      publications
        .filter((item) => !selectedState || item.state === selectedState)
        .map((item) => item.city),
    ),
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  return { availableStates: states, availableCities: cities };
}

export async function createPublication(
  input: CreatePublicationInput & { authorId: string },
  photos: Uint8Array<ArrayBuffer>[] = [],
) {
  const { authorId, privateDetails, lastContactDate, lastContactTime, likelyTransport, ...fields } = input;
  const time = lastContactTime.length === 5 ? `${lastContactTime}:00` : lastContactTime;

  try {
    return await prisma.publication.create({
      data: {
        ...fields,
        photos: photos.length ? {
          create: photos.map((content, position) => ({ content, position })),
        } : undefined,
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
      select: PUBLICATION_PUBLIC_SELECT,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new PublicationAuthorMissingError();
    }
    throw error;
  }
}

export async function listPublications(
  query: PublicationListQuery,
): Promise<PublicationListResult> {
  if (query.demo && !isDemoFeedEnabled()) throw new PublicationNotFoundError();
  if (query.demo) {
    const normalizedSearch = query.search ? normalizeText(query.search) : '';
    const normalizedCity = query.city ? normalizeText(query.city) : '';

    const filtered = DEMO_PUBLICATIONS.filter((item) => {
      if (query.status && item.status !== query.status) return false;
      if (query.state && item.state !== query.state) return false;
      if (normalizedCity && !normalizeText(item.city).includes(normalizedCity)) return false;
      if (normalizedSearch) {
        const matchesName = normalizeText(item.personName).includes(normalizedSearch);
        const matchesCity = normalizeText(item.city).includes(normalizedSearch);
        const matchesState = normalizeText(item.state).includes(normalizedSearch);
        if (!matchesName && !matchesCity && !matchesState) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return query.sort === 'oldest' ? diff : -diff;
    });

    const total = sorted.length;
    const offset = (query.page - 1) * query.limit;
    const paginated = sorted.slice(offset, offset + query.limit);
    const { availableStates, availableCities } = extractLocationFacets(DEMO_PUBLICATIONS, query.state);

    return {
      publications: paginated,
      pagination: buildPagination(query.page, query.limit, total),
      meta: {
        mode: 'demo',
        demoAvailable: true,
        availableStates,
        availableCities,
      },
    };
  }

  const where = buildPublicationWhere(query, approvedWhere);
  const [rows, total] = await Promise.all([
    prisma.publication.findMany({ where, select: APPROVED_SELECT, ...listWindow(query) }),
    prisma.publication.count({ where }),
  ]);
  const publications = rows.map(row => toApprovedDTO(row));
  return {
    publications, pagination: buildPagination(query.page, query.limit, total),
    meta: { mode: 'public', demoAvailable: isDemoFeedEnabled(), ...extractLocationFacets(publications, query.state) },
  };
}

function listWindow(query: PublicationListQuery) {
  const direction = query.sort === 'oldest' ? 'asc' : 'desc';
  return {
    orderBy: [{ createdAt: direction }, { id: direction }] as Prisma.PublicationOrderByWithRelationInput[],
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  };
}

export async function listMyPublications(
  query: PublicationListQuery,
  requesterId: string,
): Promise<PublicationListResult> {
  return queryOwnerPublications(query, requesterId);
}

async function queryOwnerPublications(
  query: PublicationListQuery,
  authorId: string,
): Promise<PublicationListResult> {
  const where = buildPublicationWhere(query, { authorId });
  const direction = query.sort === 'oldest' ? 'asc' : 'desc';

  const [rows, total] = await Promise.all([
    prisma.publication.findMany({
      where,
      select: PUBLICATION_WITH_PHOTOS_SELECT,
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.publication.count({ where }),
  ]);

  const publications = rows.map((row) =>
    toPublicPublicationDTO(row, { isOwner: true, visibility: 'OWNER_ONLY' }),
  );
  const { availableStates, availableCities } = extractLocationFacets(publications, query.state);

  return {
    publications,
    pagination: buildPagination(query.page, query.limit, total),
    meta: {
      mode: 'owner-only',
      canReview: await isReviewer(authorId),
      availableStates,
      availableCities,
    },
  };
}

export async function getPublicationById(
  id: string,
  requesterId?: string,
): Promise<{ publication: PublicPublication }> {
  if (isDemoFeedEnabled()) {
    const demoRecord = DEMO_PUBLICATIONS.find((item) => item.id === id);
    if (demoRecord) {
      return { publication: demoRecord };
    }
  }

  if (requesterId) {
    const owned = await prisma.publication.findUnique({
      where: { id, authorId: requesterId }, select: PUBLICATION_WITH_PHOTOS_SELECT,
    });
    if (owned) return { publication: toPublicPublicationDTO(owned, { isOwner: true, visibility: 'OWNER_ONLY' }) };
  }

  const approved = await prisma.publication.findUnique({ where: { id, ...approvedWhere }, select: APPROVED_SELECT });
  if (approved) return { publication: toApprovedDTO(approved) };
  if (!requesterId) throw new PublicationAuthenticationRequiredError();
  throw new PublicationNotFoundError();
}

export async function listReviewQueue(query: PublicationListQuery, reviewerId: string): Promise<PublicationListResult> {
  if (!(await isReviewer(reviewerId))) throw new PublicationNotFoundError();
  const where = { ...pendingWhere, authorId: { not: reviewerId } };
  const [rows, total] = await Promise.all([
    prisma.publication.findMany({ where, select: { ...APPROVED_SELECT, reviewRequestId: true }, ...listWindow(query) }),
    prisma.publication.count({ where }),
  ]);
  return {
    publications: rows.map(row => ({ ...toApprovedDTO(row, 'IN_REVIEW'), reviewRequestId: row.reviewRequestId ?? undefined })),
    pagination: buildPagination(query.page, query.limit, total),
    meta: { mode: 'review', availableStates: [], availableCities: [] },
  };
}

export async function changePublicationVisibility(id: string, ownerId: string, action: 'request' | 'revoke', photos = false) {
  const owned = await prisma.publication.findUnique({
    where: { id, authorId: ownerId }, select: { age: true, visibility: true },
  });
  if (!owned) throw new PublicationNotFoundError();
  if (action === 'request' && (owned.age < 18 || owned.visibility !== 'PRIVATE')) {
    throw new PublicationStatusConflictError('A solicitação exige um registro privado de pessoa adulta.');
  }
  const requesting = action === 'request';
  const result = await prisma.publication.updateMany({
    where: {
      id, authorId: ownerId,
      ...(requesting ? { visibility: 'PRIVATE', age: { gte: 18 }, privateDetails: { responsibilityConfirmed: true } } : {}),
    },
    data: {
      visibility: requesting ? 'PENDING' : 'PRIVATE',
      requestedAt: requesting ? new Date() : null,
      reviewRequestId: requesting ? randomUUID() : null,
      publishPhotos: requesting && photos,
      reviewedBy: null,
      reviewedAt: null,
    },
  });
  if (!result.count) throw new PublicationStatusConflictError('Confirme a responsabilidade no registro e confira sua visibilidade atual.');
}

export async function reviewPublication(id: string, reviewerId: string, requestId: string, approve: boolean) {
  if (!(await isReviewer(reviewerId))) throw new PublicationNotFoundError();
  const result = await prisma.publication.updateMany({
    where: { id, ...pendingWhere, reviewRequestId: requestId, authorId: { not: reviewerId } },
    data: {
      visibility: approve ? 'PUBLIC' : 'PRIVATE',
      reviewRequestId: null,
      reviewedBy: reviewerId,
      reviewedAt: new Date(),
      ...(approve ? {} : { publishPhotos: false }),
    },
  });
  if (!result.count) throw new PublicationStatusConflictError('Esta solicitação não está mais disponível para decisão.');
}

export class PublicationStatusConflictError extends Error {}

const statusTransitions: Record<PublicationStatus, readonly PublicationStatus[]> = {
  OPEN: ['LOCATED', 'CLOSED'],
  LOCATED: ['CLOSED'],
  CLOSED: [],
};

async function getOwnedPublication(id: string, requesterId: string) {
  const row = await prisma.publication.findUnique({
    where: { id, authorId: requesterId },
    select: { status: true },
  });
  if (!row) throw new PublicationNotFoundError();
  return row;
}

export async function updatePublicationStatus(id: string, requesterId: string, status: PublicationStatus) {
  const current = await getOwnedPublication(id, requesterId);
  if (current.status === status) return { id, status };
  if (!statusTransitions[current.status].includes(status)) {
    throw new PublicationStatusConflictError('O status atual não permite essa alteração.');
  }

  const result = await prisma.publication.updateMany({
    where: { id, authorId: requesterId, status: current.status },
    data: { status },
  });
  if (result.count === 0) {
    throw new PublicationStatusConflictError('O status mudou. Atualize a página e tente novamente.');
  }
  return { id, status };
}

export async function getPublicationPhoto(id: string, requesterId: string | undefined, position: number) {
  const canReview = await isReviewer(requesterId);
  const photo = await prisma.publicationPhoto.findFirst({
    where: {
      publicationId: id, position,
      publication: { OR: [
        ...(requesterId ? [{ authorId: requesterId }] : []),
        { ...approvedWhere, publishPhotos: true },
        ...(canReview ? [{ ...pendingWhere, publishPhotos: true }] : []),
      ] },
    },
    select: { content: true },
  });
  if (!photo) throw new PublicationNotFoundError();
  return photo.content;
}
