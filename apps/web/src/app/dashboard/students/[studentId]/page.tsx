import type { Metadata } from 'next';
import Link from 'next/link';
import { ID_PROOF_LABEL, formatDate, todayInIndia } from '@libms/shared';
import { Card } from '@/components/ui/card';
import { FeesPanel } from '@/features/fees/fees-panel';
import { BookingsPanel } from '@/features/students/bookings-panel';
import { StudentBadge } from '@/features/students/student-badges';
import { StudentEditForm } from '@/features/students/student-edit-form';
import { StudentFiles } from '@/features/students/student-files';
import { StudentStatusActions } from '@/features/students/student-status';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getPlans } from '@/lib/setup-data';
import { getStudentFees } from '@/lib/fee-data';
import { getStudent } from '@/lib/student-data';

export const metadata: Metadata = { title: 'Student · Library Management' };

export default async function StudentPage({
  params,
}: PageProps<'/dashboard/students/[studentId]'>) {
  const { studentId } = await params;
  const { user } = await requireSession();
  const student = await getStudent(studentId);
  const [plans, fees] = await Promise.all([getPlans(student.branchId), getStudentFees(studentId)]);
  const today = todayInIndia();
  const booking = student.currentBooking;

  const facts: [string, string | null][] = [
    ['Mobile', student.phone],
    ['WhatsApp', student.whatsapp],
    ['Email', student.email],
    ['Guardian', [student.guardianName, student.guardianPhone].filter(Boolean).join(' · ') || null],
    ['Preparing for', student.examGoal],
    ['Date of birth', student.dateOfBirth && formatDate(student.dateOfBirth)],
    [
      'ID proof',
      student.idProofType &&
        `${ID_PROOF_LABEL[student.idProofType]}${student.idProofLast4 ? ` ending ${student.idProofLast4}` : ''}`,
    ],
    ['Joined on', formatDate(student.joinedOn)],
    ['Address', student.address],
  ];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/dashboard/students" className="text-sm underline">
        Back to students
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-xl font-semibold">
            {student.name}
            <span className="text-sm font-normal text-zinc-500">#{student.admissionNo}</span>
            <StudentBadge status={student.status} membership={student.membership} />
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

      <Card title="Seat bookings">
        <BookingsPanel
          student={student}
          plans={plans}
          today={today}
          canCancel={can.cancelBookings(user.role)}
        />
      </Card>

      <Card title="Fees">
        <FeesPanel
          fees={fees}
          bookings={student.bookings}
          today={today}
          canAdjust={can.adjustFees(user.role)}
          canVoid={can.voidMoney(user.role)}
        />
      </Card>

      <Card title="Photo and ID proof">
        <StudentFiles
          studentId={student.id}
          name={student.name}
          hasPhoto={student.hasPhoto}
          hasIdProof={student.hasIdProof}
        />
      </Card>

      <Card title="Details">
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
          <summary className="cursor-pointer text-sm font-medium">Edit details</summary>
          <div className="mt-4">
            <StudentEditForm student={student} />
          </div>
        </details>
      </Card>
    </div>
  );
}
