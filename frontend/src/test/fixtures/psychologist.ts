import { json, profile } from '@/test/utils'

import type {
  CaseDetail,
  CaseSummary,
  Dashboard,
  SosDetail,
  SosSummary,
  SubmissionDetail,
  SubmissionItem,
} from '@/features/psychologist/queries'

export const NOW = '2026-12-14T02:00:00Z'
export const CASE = '00000000-0000-4000-8000-00000000c001'
export const SOS = '00000000-0000-4000-8000-00000000e001'
export const SUB = '00000000-0000-4000-8000-00000000d001'
export const EMP = '00000000-0000-4000-8000-00000000a001'

export const psychologist = () => json(200, { data: profile({ role: 'PSYCHOLOGIST', fullName: 'Trần Bình' }) })

export function page<T>(data: T[]) {
  return json(200, { data, meta: { page: 1, limit: 20, total: data.length } })
}

export function sosSummary(overrides: Partial<SosSummary> = {}): SosSummary {
  return {
    id: SOS,
    state: 'SENT_PRIMARY',
    source: 'CHAT',
    myRole: 'PRIMARY',
    employeeName: 'Lê Minh',
    aiRiskLevel: 'HIGH_RISK',
    reviewOutcome: null,
    sentAt: NOW,
    escalatedAt: null,
    acceptedAt: null,
    acceptedByMe: false,
    acknowledgedAt: null,
    ...overrides,
  }
}

export function sosDetail(overrides: Partial<SosDetail> = {}): SosDetail {
  return {
    ...sosSummary(),
    contact: { email: 'minh@congty.vn', phoneNumber: '0901234567', personalEmail: null },
    caseId: CASE,
    messages: [{ id: 'm1', sender: 'EMPLOYEE', content: 'Mình muốn tự tử', triggeredSos: true, createdAt: NOW }],
    questionSet: null,
    openAnswers: [],
    aiSignalSummary: 'Có tín hiệu nguy cơ.',
    ...overrides,
  }
}

export function dashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    kpis: { pendingSubmissions: 3, pendingSos: 1, activePlans: 2, plansDue: 1, archivedCases: 4 },
    sosBanner: [],
    routedSos: [],
    ...overrides,
  }
}

export function submissionItem(overrides: Partial<SubmissionItem> = {}): SubmissionItem {
  return {
    id: SUB,
    kind: 'CHAT',
    title: 'Áp lực deadline',
    submittedAt: NOW,
    reviewedAt: null,
    sos: null,
    caseId: CASE,
    caseCode: 'WW-CASE-2026-0001',
    employee: { id: EMP, fullName: 'Lê Minh', departmentName: 'Phòng Thử' },
    ...overrides,
  }
}

export function caseSummary(overrides: Partial<CaseSummary> = {}): CaseSummary {
  return {
    id: CASE,
    caseCode: 'WW-CASE-2026-0001',
    status: 'PENDING_REVIEW',
    employee: { id: EMP, fullName: 'Lê Minh', departmentName: 'Phòng Thử' },
    pendingSubmissions: 1,
    hasOpenSos: false,
    plan: null,
    createdAt: NOW,
    lastActivityAt: NOW,
    ...overrides,
  }
}

export function caseDetail(overrides: Partial<CaseDetail> = {}, meta: Partial<CaseDetail['case']> = {}): CaseDetail {
  return {
    case: {
      id: CASE,
      caseCode: 'WW-CASE-2026-0001',
      status: 'REVIEWED',
      readOnly: false,
      reasonForContact: null,
      createdAt: NOW,
      archivedAt: null,
      purgeScheduledAt: null,
      ...meta,
    },
    employee: {
      id: EMP,
      fullName: 'Lê Minh',
      departmentName: 'Phòng Thử',
      status: 'ACTIVE',
      email: 'minh@congty.vn',
      phoneNumber: null,
      personalEmail: null,
    },
    submissions: [{ id: SUB, kind: 'ASSESSMENT', title: null, submittedAt: NOW, reviewedAt: null, sos: null }],
    advice: [],
    evaluations: [],
    appointment: null,
    plan: null,
    checkins: [],
    privateNotes: null,
    timeline: [{ action: 'ASSESSMENT_SUBMITTED', actorRole: 'EMPLOYEE', at: NOW }],
    previousCases: [],
    ...overrides,
  }
}

export function submission(overrides: Partial<SubmissionDetail> = {}): SubmissionDetail {
  return {
    id: SUB,
    kind: 'ASSESSMENT',
    title: null,
    submittedAt: NOW,
    reviewedAt: null,
    sos: null,
    messages: [],
    aiSignalSummary: null,
    questionSet: 2,
    openAnswers: [{ position: 1, answer: 'Mình làm thêm giờ nhiều hơn.', triggeredSos: false }],
    quizChoices: [0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4],
    notReadyCount: 1,
    ...overrides,
  }
}
