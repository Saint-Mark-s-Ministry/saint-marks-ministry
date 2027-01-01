import type { NotificationType } from '@prisma/client'

export const pushNotificationCategories = {
  attendance: 'Servants Prep attendance summaries',
  conduct: 'Servants Prep conduct removals',
  lessons: 'Servants Prep lesson schedules and cancellations',
  exams: 'Exam grades and makeup bookings',
  mentoring: 'Mentor assignments',
  registrations: 'Registrations and servant applications',
  teachingReminders: 'Sunday School teaching reminders',
  rollCallReminders: 'Sunday School attendance reminders',
  absenceFollowUps: 'Sunday School absence follow-ups',
  priestNotes: 'Sunday School priest notes',
  announcements: 'General announcements',
} as const

export type PushNotificationCategory = keyof typeof pushNotificationCategories

export function isPushNotificationCategory(value: unknown): value is PushNotificationCategory {
  return typeof value === 'string' && Object.hasOwn(pushNotificationCategories, value)
}

export const pushCategoryByType = {
  GRADE_POSTED: 'exams',
  ATTENDANCE_RECORDED: 'attendance',
  LESSON_SCHEDULED: 'lessons',
  LESSON_CANCELLED: 'lessons',
  REGISTRATION_RECEIVED: 'registrations',
  REGISTRATION_APPROVED: 'registrations',
  REGISTRATION_REJECTED: 'registrations',
  REGISTRATION_INCOMPLETE: 'registrations',
  ASYNC_NOTE_REVIEWED: 'announcements',
  MENTOR_ASSIGNED: 'mentoring',
  ANNOUNCEMENT: 'announcements',
  CONDUCT_REMOVAL: 'conduct',
  SERVANT_APPLICATION_RECEIVED: 'registrations',
  SERVANT_APPLICATION_REVIEWED: 'registrations',
  CHILD_REGISTRATION_RECEIVED: 'registrations',
  CHILD_REGISTRATION_REVIEWED: 'registrations',
  PRIEST_NOTE_CREATED: 'priestNotes',
} satisfies Record<NotificationType, PushNotificationCategory>
