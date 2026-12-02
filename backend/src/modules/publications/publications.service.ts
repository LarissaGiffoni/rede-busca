import { Prisma, type PublicationTransportMode } from '@prisma/client';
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
  createdAt: true,
} as const;

type SelectedPublicationRow = {
  id: string;
  personName: string;
  age: number;
  height: string | null;
  physicalCharacteristics: string | null;
  distinguishingMarks: string | null;
  lastContactDate: Date;
  lastContactTime: Date;
  state: string;
  city: string;
  neighborhood: string;
  clothing: string | null;
  circumstances: string | null;
  likelyTransport: PublicationTransportMode | null;
  createdAt: Date;
};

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
    mode: 'demo' | 'owner-only' | 'restricted';
    availableStates: string[];
    availableCities: string[];
  };
}

export class PublicationAuthorMissingError extends Error {}
export class PublicationNotFoundError extends Error {}
export class PublicationAccessDeniedError extends Error {}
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
    status: 'OPEN',
    visibility: options.visibility,
    isOwner: options.isOwner,
    photoUrl: null,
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
  authorId: string,
): Prisma.PublicationWhereInput {
  const conditions: Prisma.PublicationWhereInput[] = [{ authorId }];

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
  requesterId?: string,
): Promise<PublicationListResult> {
  if (isDemoFeedEnabled()) {
    const normalizedSearch = query.search ? normalizeText(query.search) : '';
    const normalizedCity = query.city ? normalizeText(query.city) : '';

    const filtered = DEMO_PUBLICATIONS.filter((item) => {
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
        availableStates,
        availableCities,
      },
    };
  }

  // Sem modo demo explícito, registros não aprovados permanecem restritos ao proprietário autenticado.
  if (!requesterId) {
    return {
      publications: [],
      pagination: buildPagination(query.page, query.limit, 0),
      meta: {
        mode: 'restricted',
        availableStates: [],
        availableCities: [],
      },
    };
  }

  return queryOwnerPublications(query, requesterId);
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
  const where = buildPublicationWhere(query, authorId);
  const direction = query.sort === 'oldest' ? 'asc' : 'desc';

  const [rows, total] = await Promise.all([
    prisma.publication.findMany({
      where,
      select: PUBLICATION_PUBLIC_SELECT,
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

  const row = await prisma.publication.findUnique({
    where: { id },
    select: {
      ...PUBLICATION_PUBLIC_SELECT,
      authorId: true,
    },
  });

  if (!row) {
    throw new PublicationNotFoundError('Publicação não encontrada');
  }

  if (!requesterId) {
    throw new PublicationAuthenticationRequiredError(
      'Autenticação necessária para acessar esta publicação',
    );
  }

  if (row.authorId !== requesterId) {
    throw new PublicationAccessDeniedError(
      'Você não tem permissão para acessar esta publicação',
    );
  }

  const { authorId: _authorId, ...publicFields } = row;
  return {
    publication: toPublicPublicationDTO(publicFields, {
      isOwner: true,
      visibility: 'OWNER_ONLY',
    }),
  };
}
