import { BadRequestException, Injectable } from '@nestjs/common';
import { readSheet } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import {
  MAX_IMPORT_ROWS,
  createStudentSchema,
  todayInIndia,
  type AuthUser,
  type ImportProblem,
  type ImportResult,
} from '@libms/shared';
import { toDbDate } from '../../common/utils/dates.js';
import { retryOnWriteConflict } from '../../common/utils/prisma-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { BranchAccess } from '../branches/branch-access.service.js';

/** Sheet columns: the field, the header in the template, and other headers people use. */
const COLUMNS = [
  {
    field: 'name',
    header: 'Name',
    also: ['full name', 'student name', 'student'],
  },
  {
    field: 'phone',
    header: 'Mobile',
    also: ['mobile number', 'phone', 'phone number', 'contact'],
  },
  { field: 'whatsapp', header: 'WhatsApp', also: ['whatsapp number'] },
  { field: 'email', header: 'Email', also: ['email id', 'e-mail'] },
  {
    field: 'guardianName',
    header: "Guardian's name",
    also: ['guardian', 'father name', "father's name", 'parent name'],
  },
  {
    field: 'guardianPhone',
    header: "Guardian's mobile",
    also: [
      'guardian mobile',
      'guardian phone',
      'parent mobile',
      'father mobile',
    ],
  },
  {
    field: 'examGoal',
    header: 'Preparing for',
    also: ['exam', 'course', 'goal'],
  },
  {
    field: 'dateOfBirth',
    header: 'Date of birth',
    also: ['dob', 'birth date'],
  },
  {
    field: 'joinedOn',
    header: 'Joined on',
    also: ['joining date', 'admission date', 'date of joining'],
  },
  { field: 'address', header: 'Address', also: [] },
  { field: 'notes', header: 'Notes', also: ['remarks', 'note'] },
] as const;

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** A cell as the text the shared schema expects: dates "YYYY-MM-DD", numbers without ".0". */
function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

/** "15/08/2004" or "15-08-2004" (Indian order) → "2004-08-15"; anything else unchanged. */
export function indianDate(value: string): string {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  return match
    ? `${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}`
    : value;
}

/**
 * Bulk admission from an Excel sheet (a library moving from a register or another app): each row is
 * checked with the same rules as the admission form; rows with mistakes and mobiles already in the
 * library are skipped and reported. Students are added without seats (book seats afterwards) and
 * get no welcome message. With dryRun nothing is saved.
 */
@Injectable()
export class StudentImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  /** An empty sheet with the headers and one example row. */
  template(): Promise<Buffer> {
    return writeXlsxFile(
      [
        COLUMNS.map((c) => ({ value: c.header, fontWeight: 'bold' as const })),
        [
          'Riya Sharma',
          '9876543210',
          '',
          'riya@example.com',
          'Suresh Sharma',
          '9876500000',
          'UPSC',
          '15-08-2004',
          '01-12-2026',
          '12, MG Road, Indore',
          '',
        ],
      ],
      { columns: COLUMNS.map(() => ({ width: 20 })), stickyRowsCount: 1 },
    ).toBuffer();
  }

  async import(
    actor: AuthUser,
    input: { branchId: string; dryRun: boolean },
    file: { buffer: Buffer } | undefined,
  ): Promise<ImportResult> {
    if (!file?.buffer.length)
      throw new BadRequestException('Attach the Excel file (.xlsx)');
    await this.access.require(actor, input.branchId, 'view');

    let rows: unknown[][];
    try {
      rows = await readSheet(file.buffer);
    } catch {
      throw new BadRequestException(
        'This is not an Excel (.xlsx) file, or it is damaged',
      );
    }
    const [head, ...body] = rows;
    if (!head) throw new BadRequestException('The sheet is empty');
    const columnOf = new Map<string, number>();
    head.forEach((title, index) => {
      const name = normalize(text(title));
      const column = COLUMNS.find(
        (c) =>
          normalize(c.header) === name ||
          c.also.some((a) => normalize(a) === name),
      );
      if (column && !columnOf.has(column.field))
        columnOf.set(column.field, index);
    });
    if (!columnOf.has('name') || !columnOf.has('phone'))
      throw new BadRequestException(
        'The first row must have the headers "Name" and "Mobile" (download the template)',
      );

    const filled = body
      .map((cells, i) => ({ cells, row: i + 2 }))
      .filter(({ cells }) => cells.some((c) => text(c) !== ''));
    if (filled.length === 0)
      throw new BadRequestException(
        'The sheet has no students below the headers',
      );
    if (filled.length > MAX_IMPORT_ROWS)
      throw new BadRequestException(
        `Import at most ${MAX_IMPORT_ROWS} students at a time`,
      );

    const problems: ImportProblem[] = [];
    const valid: {
      row: number;
      data: ReturnType<typeof createStudentSchema.parse>;
    }[] = [];
    const seen = new Map<string, number>();
    for (const { cells, row } of filled) {
      const values: Record<string, string> = { branchId: input.branchId };
      for (const [field, index] of columnOf) {
        const value = text(cells[index]);
        values[field] =
          field === 'dateOfBirth' || field === 'joinedOn'
            ? indianDate(value)
            : value;
      }
      const parsed = createStudentSchema.safeParse(values);
      if (!parsed.success) {
        problems.push({
          row,
          messages: parsed.error.issues.map((issue) => {
            const field = String(issue.path[0] ?? '');
            const header = COLUMNS.find((c) => c.field === field)?.header;
            return header ? `${header}: ${issue.message}` : issue.message;
          }),
        });
        continue;
      }
      const earlier = seen.get(parsed.data.phone);
      if (earlier) {
        problems.push({ row, messages: [`Mobile: same as row ${earlier}`] });
        continue;
      }
      seen.set(parsed.data.phone, row);
      valid.push({ row, data: parsed.data });
    }

    const existing = new Set(
      (
        await this.prisma.student.findMany({
          where: {
            libraryId: actor.libraryId,
            phone: { in: valid.map((v) => v.data.phone) },
          },
          select: { phone: true },
        })
      ).map((s) => s.phone),
    );
    const fresh = valid.filter((v) => !existing.has(v.data.phone));
    const result: ImportResult = {
      dryRun: input.dryRun,
      total: filled.length,
      imported: fresh.length,
      duplicates: valid.length - fresh.length,
      problems,
    };
    if (input.dryRun || fresh.length === 0) return result;

    const today = todayInIndia();
    const saved = await retryOnWriteConflict(() =>
      this.prisma.$transaction(async (tx) => {
        const last = await tx.student.aggregate({
          where: { libraryId: actor.libraryId },
          _max: { admissionNo: true },
        });
        const first = (last._max.admissionNo ?? 0) + 1;
        return tx.student.createManyAndReturn({
          data: fresh.map(({ data }, i) => {
            const { booking: _, joinedOn, dateOfBirth, ...fields } = data;
            return {
              ...fields,
              libraryId: actor.libraryId,
              admissionNo: first + i,
              joinedOn: toDbDate(joinedOn ?? today),
              dateOfBirth: dateOfBirth ? toDbDate(dateOfBirth) : null,
              createdById: actor.id,
            };
          }),
          // A mobile added by someone else since the check above is skipped, not an error.
          skipDuplicates: true,
          select: { id: true },
        });
      }),
    );
    return {
      ...result,
      imported: saved.length,
      duplicates: valid.length - saved.length,
    };
  }
}
