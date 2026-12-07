/**
 * The certificate rule engine. Pure: it takes plain facts about one student
 * and returns the same checklist the student sees in their workspace
 * ("Attendance 85% ✓ · Practicals 6/8 · Final project pending").
 * The database side lives in progress.js; keeping this pure keeps it testable.
 */
import { ACADEMY } from '@northwear/shared/constants';

const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;

/** Percentage of a graded submission, or null if it hasn't been graded. */
export function scorePct(sub) {
  if (!sub || sub.status !== 'graded' || !(sub.maxScore > 0)) return null;
  return Math.round((sub.score / sub.maxScore) * 1000) / 10;
}

export function gradeFor(pct) {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return null;
  return ACADEMY.GRADE_BANDS.find((b) => pct >= b.min)?.label ?? null;
}

/**
 * @param {object} input
 * @param {{minAttendancePct:number, mustPassAllPracticals:boolean, passMarkPct:number, finalProject:boolean}} input.rules
 * @param {{attended:number, held:number}} input.attendance  sessions so far
 * @param {Array<{id:string,title:string,isPractical:boolean,isFinalProject:boolean,submission?:{status:string,score?:number,maxScore?:number}|null}>} input.assignments
 * @param {number} [input.balanceDue]
 */
export function evaluateCertificate({ rules = {}, attendance = { attended: 0, held: 0 }, assignments = [], balanceDue = 0 }) {
  const minAttendance = rules.minAttendancePct ?? 80;
  const passMark = rules.passMarkPct ?? 50;
  const checks = [];

  /* Attendance */
  const held = attendance.held || 0;
  const pct = held ? Math.round((attendance.attended / held) * 100) : 0;
  const attendanceOk = minAttendance <= 0 || (held > 0 && pct >= minAttendance);
  checks.push({
    key: 'attendance',
    label: held ? `Attendance ${pct}%` : 'Attendance',
    passed: attendanceOk,
    detail: held ? `${attendance.attended} of ${held} sessions · needs ${minAttendance}%` : `No sessions yet · needs ${minAttendance}%`,
    progress: held ? Math.min(1, pct / Math.max(1, minAttendance)) : 0,
  });

  /* Practicals (the final project is checked on its own) */
  const passes = (a) => {
    const p = scorePct(a.submission);
    return p !== null && p >= passMark;
  };
  const practicals = assignments.filter((a) => a.isPractical && !a.isFinalProject);
  const passedPracticals = practicals.filter(passes).length;
  if (rules.mustPassAllPracticals !== false && practicals.length) {
    const waiting = practicals.filter((a) => a.submission?.status === 'submitted').length;
    const redo = practicals.filter((a) => a.submission?.status === 'resubmit' || (a.submission?.status === 'graded' && !passes(a))).length;
    checks.push({
      key: 'practicals',
      label: `Practicals ${passedPracticals}/${practicals.length}`,
      passed: passedPracticals === practicals.length,
      detail: [
        `Pass mark ${passMark}%`,
        waiting ? `${waiting} awaiting grading` : null,
        redo ? `${redo} to redo` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      progress: passedPracticals / practicals.length,
    });
  }

  /* Final project */
  if (rules.finalProject !== false) {
    const fp = assignments.find((a) => a.isFinalProject);
    if (fp) {
      const sub = fp.submission;
      const p = scorePct(sub);
      let label = 'Final project pending';
      if (sub?.status === 'submitted') label = 'Final project awaiting grading';
      else if (sub?.status === 'resubmit') label = 'Final project: resubmission requested';
      else if (p !== null) label = p >= passMark ? `Final project ${p}%` : `Final project ${p}%, below the pass mark`;
      checks.push({ key: 'finalProject', label, passed: p !== null && p >= passMark, detail: `Pass mark ${passMark}%`, progress: p !== null && p >= passMark ? 1 : sub ? 0.5 : 0 });
    }
  }

  /* Fees: a certificate is released once the course is paid for. */
  checks.push({
    key: 'fees',
    label: balanceDue > 0 ? `${naira(balanceDue)} balance` : 'Fees paid',
    passed: !(balanceDue > 0),
    detail: balanceDue > 0 ? 'Settle the balance to release your certificate' : 'Thank you',
    progress: balanceDue > 0 ? 0 : 1,
  });

  /* Grade: the average of every graded practical and the final project. */
  const graded = assignments.filter((a) => a.isPractical || a.isFinalProject).map((a) => scorePct(a.submission)).filter((p) => p !== null);
  const averagePct = graded.length ? Math.round((graded.reduce((s, p) => s + p, 0) / graded.length) * 10) / 10 : null;

  const eligible = checks.every((c) => c.passed);
  return {
    eligible,
    checks,
    averagePct,
    grade: gradeFor(averagePct),
    summary: checks.map((c) => `${c.label}${c.passed ? ' ✓' : ''}`).join(' · '),
  };
}
