import Link from 'next/link';
import { formatDate, formatRupees, type StudentSummary } from '@libms/shared';
import { StudentAvatar, StudentBadge } from './student-badges';
import { getT } from '@/lib/i18n/server';

export async function StudentTable({
  students,
  showBranch,
}: {
  students: StudentSummary[];
  showBranch: boolean;
}) {
  const t = await getT();
  if (students.length === 0)
    return <p className="text-sm text-zinc-500">{t('No students match.')}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-4 font-medium">{t('Student')}</th>
            <th className="py-2 pr-4 font-medium">{t('Mobile')}</th>
            <th className="py-2 pr-4 font-medium">{t('Seat')}</th>
            <th className="py-2 pr-4 font-medium">{t('Till')}</th>
            <th className="py-2 pr-4 font-medium">{t('Status')}</th>
            <th className="py-2 pr-4 text-right font-medium">{t('Fees due')}</th>
            {showBranch && <th className="py-2 font-medium">{t('Branch')}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {students.map((student) => {
            const booking = student.currentBooking;
            return (
              <tr key={student.id}>
                <td className="py-2 pr-4">
                  <Link
                    href={`/dashboard/students/${student.id}`}
                    className="flex items-center gap-3 hover:underline"
                  >
                    <StudentAvatar
                      id={student.id}
                      name={student.name}
                      hasPhoto={student.hasPhoto}
                    />
                    <span>
                      <span className="font-medium">{student.name}</span>
                      <span className="ml-2 text-xs text-zinc-500">#{student.admissionNo}</span>
                    </span>
                  </Link>
                </td>
                <td className="py-2 pr-4 whitespace-nowrap">{student.phone}</td>
                <td className="py-2 pr-4 whitespace-nowrap">
                  {booking ? (
                    <>
                      <span className="font-medium">{booking.seatLabel}</span>
                      <span className="text-zinc-500"> · {booking.shiftName}</span>
                    </>
                  ) : (
                    <span className="text-zinc-400">—</span>
                  )}
                </td>
                <td className="py-2 pr-4 whitespace-nowrap">
                  {booking ? formatDate(booking.endDate) : '—'}
                </td>
                <td className="py-2 pr-4">
                  <StudentBadge status={student.status} membership={student.membership} />
                </td>
                <td
                  className={`py-2 pr-4 text-right whitespace-nowrap ${student.duePaise > 0 ? 'font-medium text-red-700 dark:text-red-400' : 'text-zinc-400'}`}
                >
                  {student.duePaise > 0 ? formatRupees(student.duePaise) : '—'}
                </td>
                {showBranch && (
                  <td className="py-2 text-zinc-600 dark:text-zinc-400">{student.branchName}</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
