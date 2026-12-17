import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ID_PROOF_LABEL,
  formatDate,
  formatMinutes,
  todayInIndia,
  type StudentAttendance,
} from '@libms/shared';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { CheckButton } from '@/features/attendance/check-button';
import { FeesPanel } from '@/features/fees/fees-panel';
import { BookingsPanel } from '@/features/students/bookings-panel';
import { StudentBadge } from '@/features/students/student-badges';
import { StudentEditForm } from '@/features/students/student-edit-form';
import { StudentFiles } from '@/features/students/student-files';
import { StudentStatusActions } from '@/features/students/student-status';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getStudentAttendance } from '@/lib/daily-data';
import { getPlans } from '@/lib/setup-data';
import { getStudentFees } from '@/lib/fee-data';
import { getStudent } from '@/lib/student-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Student · Library Management' };

export default async function StudentPage({
  params,
}: PageProps<'/dashboard/students/[studentId]'>) {
  const t = await getT();
  const { studentId } = await params;
  const { user } = await requireSession();
  const student = await getStudent(studentId);
  const today = todayInIndia();
  const [plans, fees, attendance] = await Promise.all([
    getPlans(student.branchId),
    getStudentFees(studentId),
    getStudentAttendance(studentId, today.slice(0, 7)),
  ]);
  const booking = student.currentBooking;

  const facts: [string, string | null][] = [
    [t('Mobile'), student.phone],
    [t('WhatsApp'), student.whatsapp],
    [t('Email'), student.email],
    [
      t('Guardian'),
      [student.guardianName, student.guardianPhone].filter(Boolean).join(' · ') || null,
    ],
    [t('Preparing for'), student.examGoal],
    [t('Date of birth'), student.dateOfBirth && formatDate(student.dateOfBirth)],
    [
      t('ID proof'),
      student.idProofType &&
        `${t(ID_PROOF_LABEL[student.idProofType])}${student.idProofLast4 ? ` ${t('ending {last4}', { last4: student.idProofLast4 })}` : ''}`,
    ],
    [t('Joined on'), formatDate(student.joinedOn)],
    [t('Address'), student.address],
  ];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/dashboard/students" className="text-sm underline">
        {t('Back to students')}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-xl font-semibold">
            {student.name}
            <span className="text-sm font-normal text-zinc-500">#{student.admissionNo}</span>
            <StudentBadge status={student.status} membership={student.membership} />
            {student.messagesOff && <Badge>{t('WhatsApp off')}</Badge>}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {student.branchName}
            {booking &&
              ` · Seat ${booking.seatLabel}, ${booking.shiftName} (${booking.startTime}–${booking.endTime}) till ${formatDate(booking.endDate)}`}
          </p>
        </div>
        <StudentStatusActions
          id={student.id}
          name={student.name}
          status={student.status}
          canDelete={can.deleteStudents(user.role)}
        />
      </div>

      <Card title={t('Seat bookings')}>
        <BookingsPanel
          student={student}
          plans={plans}
          today={today}
          canCancel={can.cancelBookings(user.role)}
        />
      </Card>

      <Card title={t('Fees')}>
        <FeesPanel
          fees={fees}
          bookings={student.bookings}
          today={today}
          canAdjust={can.adjustFees(user.role)}
          canVoid={can.voidMoney(user.role)}
        />
      </Card>

      <Card title={t('Attendance this month')}>
        <AttendanceSummary
          attendance={attendance}
          studentId={student.id}
          name={student.name}
          canCheck={student.status === 'ACTIVE'}
        />
        {can.viewMessages(user.role) && (
          <Link
            href={`/dashboard/messages?student=${student.id}`}
            className="mt-4 inline-block text-sm underline"
          >
            WhatsApp messages sent to {student.name.split(' ')[0]}
          </Link>
        )}
      </Card>

      <Card title={t('Photo and ID proof')}>
        <StudentFiles
          studentId={student.id}
          name={student.name}
          hasPhoto={student.hasPhoto}
          hasIdProof={student.hasIdProof}
        />
      </Card>

      <Card title={t('Details')}>
        <dl className="mb-6 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-zinc-500">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        {student.notes && <p className="mb-6 text-sm whitespace-pre-line">{student.notes}</p>}
        <details>
          <summary className="cursor-pointer text-sm font-medium">{t('Edit details')}</summary>
          <div className="mt-4">
            <StudentEditForm student={student} />
          </div>
        </details>
      </Card>
    </div>
  );
}

const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });

async function AttendanceSummary({
  attendance,
  studentId,
  name,
  canCheck,
}: {
  attendance: StudentAttendance;
  studentId: string;
  name: string;
  canCheck: boolean;
}) {
  const t = await getT();
  const recent = attendance.visits.slice(0, 8);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-8 text-sm">
          <div>
            <p className="text-xs text-zinc-500">{t('Days present')}</p>
            <p className="text-xl font-semibold tabular-nums">{attendance.daysPresent}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{t('Right now')}</p>
            <p className="text-xl font-semibold">
              {attendance.inside
                ? `Inside since ${time.format(new Date(attendance.inside.checkInAt))}`
                : t('Not inside')}
            </p>
          </div>
        </div>
        {canCheck && (
          <CheckButton
            studentId={studentId}
            name={name}
            inside={Boolean(attendance.inside)}
            size="md"
          />
        )}
      </div>
      {recent.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('No visits this month yet.')}</p>
      ) : (
        <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-900">
          {recent.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span>{formatDate(v.date)}</span>
              <span className="text-zinc-600 tabular-nums dark:text-zinc-400">
                {time.format(new Date(v.checkInAt))} –{' '}
                {v.checkOutAt ? time.format(new Date(v.checkOutAt)) : 'inside'}
                {v.autoClosed && ' (auto)'}
                {v.lateByMinutes > 0 && (
                  <>
                    {' '}
                    <Badge tone="amber">{formatMinutes(v.lateByMinutes)} late</Badge>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
