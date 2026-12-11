# Permissions

Complete reference for authorization in this application. **Read this before
touching any authorization code.** The target identity and permission model is
specified in [`sunday-school-feature-spec.md`](sunday-school-feature-spec.md).

## Migration state

The application is in a compatibility phase. Existing routes still read the
legacy `User.role` and `SundaySchoolServantAssignment` access resolver so the
current application keeps working. The additive foundation also stores:

- multi-valued role tags in `UserRoleAssignment`;
- Servants Prep mentor history in `MentorAssignment`;
- Sunday School scope in year-bound servant assignments; and
- guardian and child relationships separately from role tags.

During this phase, legacy columns are not removed. New routes should resolve a
server-side `AuthorizationContext` from `lib/authorization.ts`; they must not
authorize from JWT role claims. Existing routes are migrated in small,
reversible groups after their backfill counts have been reconciled.

Two different models coexist, and using the wrong one is the most likely way to
introduce a security bug here:

| Mode | Model | Source of truth |
|---|---|---|
| Servants Prep | **Role-based** — pure `role → boolean` allowlists | `lib/roles.ts` |
| Sunday School | **Assignment-based** — authority over a named scope | `lib/sunday-school-access.ts` |

The reason for the split is in [Why Sunday School is not
role-based](#why-sunday-school-is-not-role-based) below. The short version is:
role tags say which modes a person participates in, while assignments say
which records they may reach.

---

## Legacy primary role

`UserRole` remains during compatibility and drives the existing UI. It is not
the long-term authorization source of truth. `RoleTag` is the multi-valued
identity model; a person may simultaneously be a priest, a Servants Prep
servant, and a Sunday School servant.

Tags grant participation, not record scope. A `SUNDAY_SCHOOL_SERVANT` tag alone
cannot reveal a class, and a `MENTOR` tag alone cannot reveal a student. Active
assignments or guardian relationships grant that scope.

Mentors can expand **My mentees → Show details → Attendance history** to read
the dates, lesson titles, and recorded attendance marks for their assigned Prep
students. `GET /api/students/[id]/attendance` reloads `AuthorizationContext` on
every request: disabled accounts are denied, current Prep staff tags allow all
Prep students, and other accounts need the current active `MentorAssignment`
and active enrollment represented by `prepStudentScope`. JWT role claims and
Sunday School assignments cannot grant this access. Reconcile durable mentor
assignments and role tags before rollout, as required by the compatibility
workflow. Ending an assignment removes access on the next request.

This read-only endpoint returns only recorded lesson dates/titles, marks, and
the flags needed to distinguish N/A records. It excludes exam days and cancelled
or no-class lessons, never invents absences for unrecorded lessons, and returns
no lesson records for current async students. The panel fetches on expansion,
rechecks on reopening/focus, isolates caches by viewer, and hides cached history
while revalidating or after denial. No attendance edits or broader profile
access are added. No schema or configuration change is required.

Mentor candidate selection uses `lib/mentor-eligibility.ts`, rather than the
legacy `canBeMentor(role)` helper alone. Enabled accounts with an active
`SUPER_ADMIN`, `PRIEST`, `SERVANTS_PREP_SERVANT`, or `SUNDAY_SCHOOL_SERVANT` tag
may be selected. Accounts with no role-tag history retain the legacy mentor
eligibility fallback during migration; revoked tags never trigger that fallback.
Being eligible grants no Prep access by itself. Admin enrollment creation and
mentor updates synchronize the compatibility dashboard role from current tags
and active mentor assignments in the same transaction, including the previous
mentor on reassignment or removal. A tagged Sunday School servant therefore
receives limited mentor access when assigned, without becoming a Prep leader.

Self-assignment and self-removal also maintain `MentorAssignment` history and
synchronize the dashboard role in the same serializable transaction. Removing
the final active mentee returns a Sunday School servant to `SERVANT`; another
active mentee keeps `MENTOR` access. Single/bulk enrollment status changes and
mentor-form reactivation re-evaluate the linked mentors too. Deleting a student
account also re-evaluates their former mentors. Withdrawn and
graduated enrollments do not grant mentor access. Priest, Super Admin and Prep
staff tags retain their higher access, and Sunday School tags and assignments
are preserved. Role changes invalidate existing sessions through the identity
security trigger, so the affected person must sign in again. The live attendance
scope also stops allowing a student as soon as their assignment ends.

Promoting a student to Year 2 ends their previous mentor assignments and clears
the assigned account and mentor contact fields. Active Year 2 students need a
submitted form for the active academic year before an app mentor account may be
assigned. Prior application or enrollment details cannot fill in that form.
Enabled Servants Prep servants and super admins without a Priest tag receive
in-app review notifications and can verify the submitted version from Student
roster. Verification does not grant the submitted contact an account or mentoring
scope. See [Year 2 mentor renewal](year-two-mentor-renewal.md), including the
one-time repair for older carried-over assignments.

Creating a Sunday School servant assignment automatically grants the active
`SUNDAY_SCHOOL_SERVANT` tag in the same transaction when it is missing. This
keeps mode access and assignment scope consistent without making the tag itself
grant access to any roster.

| Role | Prep program | Sunday School | Manages users |
|---|---|---|---|
| `SUPER_ADMIN` | Full | Every class; confidential notes to priests excluded | All users |
| `PRIEST` | View and edit | View and edit every class and age group | None |
| `SERVANT_PREP` | Full | **Only if personally assigned** | `STUDENT`, `MENTOR` |
| `MENTOR` | Own mentees, read-only | None | None |
| `STUDENT` | Own data, read-only | None | None |
| `SERVANT` | **None** | Only their assignments | None |

Two rules that hold in both directions:

- **`SERVANT` has no prep-side permission.** Every prep helper is an explicit
  allowlist, so this holds by construction rather than by remembering to
  exclude it. `__tests__/lib/roles.test.ts` pins it — keep that test passing
  when you add a helper.
- **`SERVANT_PREP` has no Sunday School permission.** Running the prep program
  confers nothing in the other mode.

Active Servants Prep students may create, reschedule, and cancel their own
makeup exam bookings through `/api/makeup-exams`. This self-service exception
does not grant exam or score editing. The route resolves current role tags
from the database, filters eligible failed or missed exams to the student's program
years (both curriculum years for async students) and enrollment academic years (the active academic year when the
starting year is unknown), and ignores client-supplied student identities.
Only prep administrators and priests can read the full booking list; mentors
and Sunday School-only participants have no access to it. Active Super Admins
may configure an enabled staff/priest account’s makeup booking notification
subscription on Users, through the audited `/api/admin/users/[id]/makeup-notifications`
endpoint. View as and priest read-only sessions cannot change subscriptions. The
setting grants no role or exam access; delivery checks current subscription and
staff tags again.

Active Servants Prep students may also upload their own confession slips
through `/api/slips/mine` (page: `/dashboard/student/confession`). The route
resolves role tags and the enrollment from the database and ignores any
client-supplied student identity. A student may upload only for a two-month
period of the active academic year that is open or has ended (not the period
their registration covers, and not a future one), and may replace only a slip
they uploaded themselves while it is awaiting verification. A Super Admin or
Servants Prep servant can verify the exact file they reviewed in the Confession
Tracker, using the same review permissions as the mentor form. The review
records the reviewer and time. Servants still list, upload, and remove slips
through `/api/slips`. Staff-recorded slips are verified when uploaded.

Original grade writes and `/api/exams/[id]/makeup-scores` resolve current
role tags from the database. `SUPER_ADMIN`, `PRIEST`, and
`SERVANTS_PREP_SERVANT` may record or correct grades. Priests may read makeup
history; students, mentors, and Sunday School-only servants cannot reach the
makeup grading endpoint. Disabled accounts cannot grade.

`PRIEST` can edit ministry records across both modes. Account management,
access-tag administration, contact-book grants, MCP token access, and feedback
moderation remain separately restricted to their existing account permissions.

---

Enabled Super Admins and Servants Prep servants can correct eligible students’
mentor contact fields and replace their signed approval forms through
`/api/students/[id]/mentor-information` and its `/upload` endpoint. The routes
resolve live role tags, reject View as/read-only/disabled actors and priests,
validate source versions and audit changes. Current-year corrections return to
pending verification; they grant no account access and never reactivate an
enrollment. Approval stays in the existing guarded review endpoint.

## Servants Prep: role helpers

All in `lib/roles.ts`. Each is a pure function of the role, safe to call on the
client, and used identically on both sides.

### Identity

| Helper | True for |
|---|---|
| `isSuperAdmin` | `SUPER_ADMIN` |
| `isPriest` | `PRIEST` |
| `isServantPrep` | `SERVANT_PREP` |
| `isMentor` | `MENTOR` |
| `isStudent` | `STUDENT` |
| `isServant` | `SERVANT` |
| `isAdmin` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` |

### Capability

| Helper | True for | Governs |
|---|---|---|
| `canAccessAdmin` | admin roles | Viewing the admin dashboard |
| `canManageData` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Attendance, exams, curriculum writes |
| `canManageCurriculum` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Lessons |
| `canManageExams` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Exams and scores |
| `canManageEnrollments` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Enrollment records |
| `canAssignMentors` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Mentor assignment |
| `canSelfAssignMentees` | `MENTOR` | A mentor claiming mentees |
| `canBeMentor` | `SUPER_ADMIN`, `SERVANT_PREP`, `MENTOR` | Eligibility to hold mentees |
| `canViewStudents` | admin roles + `MENTOR` | Student lists (mentors filtered to their own) |
| `isReadOnlyAdmin` | None | Compatibility helper; admin roles may edit |
| `canReviewAsyncNotes` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Approving async note submissions |
| `canSetAsyncStatus` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Marking a student async |
| `canSubmitAsyncContent` | `STUDENT` | Submitting notes (must also *be* async) |
| `canManageInviteCodes` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Registration invite codes |
| `canReviewRegistrations` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | Approving registrations |
| `canViewRegistrations` | admin roles | Reading registration submissions |
| `canReviewServantApplications` | `SUPER_ADMIN` | Reviewing Sunday School servant sign-ups |
| `canManageSundaySchool` | `SUPER_ADMIN`, `PRIEST`, `SERVANT_PREP` | **Prep-side only** — the async serving-verification flow (codes, logs). Not Sunday School mode. |

### User management

| Helper | Meaning |
|---|---|
| `canManageUsers` | `SUPER_ADMIN`, `SERVANT_PREP` may manage *some* users |
| `canManageAllUsers` | `SUPER_ADMIN` alone may manage *any* user |
| `SERVANT_PREP_MANAGEABLE_ROLES` | `[STUDENT, MENTOR]` |
| `canServantPrepManageRole(target)` | Whether a `SERVANT_PREP` may act on that role |

`SERVANT` is deliberately **not** in `SERVANT_PREP_MANAGEABLE_ROLES`. Servant
accounts are created by `SUPER_ADMIN` only. Enforced in `app/api/users/route.ts`,
`app/api/users/[id]/route.ts`, and `app/api/profile-picture/upload/route.ts`.

A `SERVANT_PREP` also cannot use a role filter on `GET /api/users` to look
outside their permitted set — the filter can only narrow it.

---

## Sunday School: assignment-based authority

### The model

A `SundaySchoolServantAssignment` row says: **this person**, for **this
academic year**, has **this authority** over **this scope**.

- **Authority** — `SundaySchoolAuthority`: `SERVANT` or `COORDINATOR`
- **Scope** — exactly one of `classId` or `ageGroupId`. Never both, never
  neither. Prisma cannot express that, so the API validates it.

An **age group** (`SundaySchoolAgeGroup`) is a band like Elementary, Middle
School, or High School, owning a set of grade levels. A class's band is
**derived from its `level`** — whichever age group lists it. There is no
`ageGroupId` on the class, so moving a grade between bands re-parents its
classes with no migration.

### Who can do what

| Who | Scope | Powers |
|---|---|---|
| `SUPER_ADMIN` | Everything | All of the below, everywhere, plus age groups and servant accounts |
| `PRIEST` | Everything | All class and age-group ministry operations; no account administration |
| Age-group coordinator | Every class in their band | Everything a class coordinator can, **plus create and delete classes** in that band. Sees only their own band. |
| Class coordinator | One class | Edit the class, staff it, manage its children, and record child and servant attendance. **No** create/delete. |
| Servant of a class | One class | That class's children and weekly child attendance; no servant-attendance entry or reporting |
| Anyone else, including an unassigned `SERVANT_PREP` | — | Nothing |

`SERVANT`, `MENTOR`, and `SERVANT_PREP` accounts may be assigned directly. A
`SUPER_ADMIN` may also be assigned when they have an active
`SUNDAY_SCHOOL_SERVANT` tag, allowing an administrator to personally serve a
class. Priests oversee every class without a personal servant assignment.

### The role helpers that remain

Only these four things about Sunday School are genuinely role-derived:

| Helper | True for | Meaning |
|---|---|---|
| `canAdministerSundaySchool` | `SUPER_ADMIN`, `PRIEST` | Age groups and any class; account management uses separate helpers |
| `seesAllSundaySchoolClasses` | `SUPER_ADMIN`, `PRIEST` | Visibility without an assignment |
| `isSundaySchoolReadOnly` | None | Compatibility helper; no role is read-only |
| `canBeAssignedToSundaySchool` | `SERVANT`, `MENTOR`, `SERVANT_PREP`; tagged `SUPER_ADMIN` | May receive an assignment |

Everything else goes through the resolver.

### Using the resolver

Active async prep students may read upcoming lesson resources for the explicit
class linked to their active `SundaySchoolAssignment` in the active prep academic
year. `GET /api/sunday-school/lessons` checks enrollment and rotation records in
the database; this limited read path does not create a ministry servant assignment
or grant roster, attendance, owner-assignment, or lesson-editing powers. A grade
alone never grants class access. Other student accounts still use child links.

```typescript
import {
  getSundaySchoolAccess,
  canServeClass,
  canCoordinateClass,
  canTakeServantAttendance,
  canCreateClassAtLevel,
  canDeleteClass,
  canCoordinateAgeGroup,
  canViewClass,
  visibleClassFilter,
} from "@/lib/sunday-school-access"

// One DB round trip; defaults to the active academic year
const access = await getSundaySchoolAccess(user)

if (!canServeClass(access, classId)) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 })
}
```

`getSundaySchoolAccess` returns a `SundaySchoolAccess`:

| Field | Meaning |
|---|---|
| `isAdmin` | `SUPER_ADMIN` or `PRIEST` — passes ministry scope checks |
| `readOnly` | Reserved for explicitly read-only contexts; false for current roles |
| `canRead` | Has any way into the mode at all |
| `servantClassIds` | Classes they serve |
| `coordinatorClassIds` | Classes they coordinate — direct assignments **plus** every class expanded from their bands |
| `coordinatorAgeGroupIds` | Bands they coordinate |
| `coordinatorLevels` | Grade levels those bands own — what gates class creation |
| `visibleClassIds` | `'all'` for admin/priest, otherwise the visible set |

The predicates over it are pure, so they unit-test without a database — see
`__tests__/lib/sunday-school-access.test.ts`.

Legacy routes use `visibleClassFilter(access)`. New code should use the
explicit `ResourceScope` helpers in `lib/authorization.ts`: `none`, `all`, or
an ID set. `none` becomes `id IN []`; it must never become `undefined`, because
an omitted Prisma filter can accidentally mean unrestricted access.

### Non-negotiable rules

1. **Always re-derive authority from the database inside the route.** The
   `session.user.sundaySchool` standing (`{ hasAccess, isCoordinator }`, set in
   `lib/auth.ts`) exists only to decide whether to render a nav entry. It is
   coarse and up to a minute stale. Never authorize from it.
2. **Never grant Sunday School power from a prep role.** If you are about to
   write `role === 'SERVANT_PREP'` in a Sunday School route, that is the bug
   this model was built to prevent.
3. **Check the destination, not just the source.** Moving a child or a class
   needs authority over where it is going, or someone could push a record into
   a class they have nothing to do with.
4. **Guardian contact is sensitive.** Children are minors. It is returned only
   by `/api/sunday-school/children*` and `/api/sunday-school/families`, scoped
   to people who can see at least one child in that family — never from the
   dashboard summary or the command palette.
   The one public write path, `/api/public/roster-signup`, *collects* guardian
   contact for a single child and returns none — see
   [`sunday-school-mode.md`](sunday-school-mode.md), "Roster sign-up links".
5. **A grade level belongs to at most one age group.** Enforced by
   `assertLevelsUnclaimed` on every age-group write. Without it a class would
   sit in two bands and answer to two coordinators.

### Public Sunday School routes

`app/api/public/roster-signup` has no session. It is reached with a temporary
`SundaySchoolRosterLink` token and its authority comes entirely from that row:
the class, Sunday School year, and grade level are read from the link, never
from the request, so it can only ever write to the one roster the link was
created for. It is bounded by `expiresAt`, `maxUses`, and `revokedAt`, returns
nothing about the roster, and never overwrites a field a servant filled in.
Minting a link requires `canServeClass`, exactly like adding a child by hand.

The Children page now exposes only **Contact update QR**. These links have a
stored `contactUpdateOnly` purpose. Neither request parameters nor form fields
can change that purpose or destination. They require an exact first name, last
name, and existing birth date for one active child in the link's class and an
open Sunday School year. Only missing `cellPhone` and `guardianPhone` fields
may be filled, with blankness and identity rechecked in each update. They cannot
create/reactivate children, change placement, edit family records, or trigger
family matching. No-match, duplicate-match, and already-filled submissions all
return the same acknowledgement. Name and network attempt limits supplement
the link’s fixed two-hour expiry and revocation. Contact links have no total
submission cap; their use counter is informational only. Existing sign-up links retain their
original behavior; the sign-up QR action is hidden for now.

A shared class QR plus name/date of birth is **not identity verification**.
Someone who knows a peer's details can submit a previously missing phone.
Servants should distribute it during class and close it afterward. Corrections
and uncertain identities go to a servant. Individual child tokens or servant
approval would be needed for stronger identity assurance.

It lives outside `app/api/sunday-school/` on purpose. If you add another public
route, put it under `app/api/public/` too — the absence of a session should be
visible in the path, not just in a comment.

### Shared product feedback

The feedback board is shared by Sunday School and Servants Prep. It is a product
forum, not a write to ministry records. Sunday School participants and prep staff
(`SUPER_ADMIN`, `SERVANT_PREP`, `PRIEST`) may submit ideas and vote. Prep staff
use `/dashboard/admin/feedback`; Sunday School uses `/dashboard/servants/feedback`.
A prep role grants feedback participation only, never Sunday School class access.
`getFeedbackAccess` reloads the current account role and disabled state from the
database and combines prep staff eligibility with `getSundaySchoolAccess`.
Disabled accounts are denied. Feedback moderation remains separate from ministry
editing. Priests may edit or delete only
their own open ideas and never receive moderation authority; changing idea statuses or deleting another person's idea
remains `SUPER_ADMIN`-only. All feedback routes call `getFeedbackAccess`;
prep students and mentors without Sunday School access remain denied.
Only `SUPER_ADMIN` may publish, edit, or remove the single official response
on an idea. Everyone who can view feedback sees it attributed to the
“Development Team”; the responding admin's ID is retained in the database
for accountability but is never included in feedback API responses.

### MCP token access (feedback)

`/api/mcp` lets an MCP client (e.g. Claude Code) inspect application records
and triage feedback. It is authenticated by an `McpApiToken` bearer token, not a session. A token acts as
exactly one `SUPER_ADMIN`; on **every request** `lib/mcp-tokens.ts` re-loads the
owner, requires `canAdministerSundaySchool(role)`, and feedback tools re-check
`canModerateFeedback(access)`. Demoting the owner, revoking, or expiring the
token or disabling the owner cuts access immediately. Tokens are stored as
SHA-256 hashes, shown once at creation, and managed with `bun scripts/admin.ts mcp-token-create|list|revoke`.
Read-only inspection tools additionally require the current `SUPER_ADMIN` role
and administrator access. They use an explicit scalar field allowlist, with no
relation expansion or arbitrary SQL. Guardian contacts, credentials, answer
keys, arbitrary JSON and confidential pastoral notes are excluded. The new tools
do not add write access. Existing feedback moderation tools remain available;
nothing else in the app accepts these tokens. See the [inspection tool guide](sunday-school-mode.md#application-mcp-server).

---

## Alhan

Alhan access is assignment-based too, but separate from Sunday School: it comes
only from an `AlhanServantAssignment` (or `SUPER_ADMIN` / `PRIEST` administration),
resolved by `getAlhanAccess` in `lib/alhan-access.ts`. A Sunday School assignment,
`SERVANT_PREP` role or prep authority grants nothing there, and vice versa. See
[`alhan.md`](alhan.md).

---

## Why Sunday School is not role-based

The first implementation gave the `SERVANT_PREP` role blanket Sunday School
power. That was wrong: a prep servant with no Sunday School involvement could
create servant accounts, staff classes, and edit any child's record.

Adding roles like `HIGH_SCHOOL_COORDINATOR` would not have fixed it:

- It bakes one org chart into a Postgres enum. Splitting Elementary later, or
  handing one person both Middle and High, becomes a migration.
- `User.role` holds a single value, so a `SERVANT_PREP` who *also* coordinates
  High School still could not be described.

What the ministry actually has is one idea at three sizes — authority over a
class, over a band, or over everything. That is a **scope**, and scopes belong
in data. Every case is now a row: a High School Coordinator is a `COORDINATOR`
assignment scoped to the High School age group. Adding a Pre-K coordinator, or
moving Grade 6 from Elementary to Middle, is data entry.

---

## Session and client-side guards

Passkey management (`/api/passkeys`) is self-service account security for all
active roles, including priests, and grants no ministry-record authority.
Every request reloads the current user, verifies the session auth version, and
rejects disabled accounts, forced password changes, and View as mode. Adding or
removing a passkey also requires a sign-in within ten minutes. See
[`passkeys.md`](passkeys.md) for verification, domain configuration, and rollout.

The JWT carries a coarse standing so synchronous renders (the navbar switcher,
page guards) do not need a fetch:

```typescript
session.user.sundaySchool // { hasAccess: boolean, isCoordinator: boolean, hasHomeworkAccess: boolean }
session.user.ministryMembership // { sundaySchoolServant: boolean, servantsPrepLeader: boolean }
```

These are recomputed on sign-in and on the periodic (~60s) token revalidation in
`lib/auth.ts`. Assignment changes therefore take effect within about a minute
for navigation purposes — and immediately for anything the server enforces.

Page guards:

| Hook | Use for |
|---|---|
| `useAdminGuard(roleCheck)` | Prep pages — takes a role predicate |
| `useSundaySchoolGuard()` | Sunday School pages — reads session standing |

Both redirect to `/login` when signed out and `/dashboard` when unauthorized.
Neither is a security boundary; the API is.

Per-class affordances come from the **API payload**, not from the client
re-deriving anything: list and detail responses carry `canServe`,
`canCoordinate`, `canTakeServantAttendance`, and `canDelete` for each class.

---

## Testing authorization

| File | Covers |
|---|---|
| `__tests__/lib/roles.test.ts` | Every prep helper; `SERVANT` denied across all of them; `SERVANT_PREP` cannot manage a `SERVANT` |
| `__tests__/lib/sunday-school-access.test.ts` | The predicates: band coordinator reaches their band and nothing outside it; class coordinator cannot create or delete; unassigned `SERVANT_PREP` gets nothing; `PRIEST` reads and edits across classes; level-ownership rules |
| `__tests__/api/api-authorization.test.ts` | Route-level expectations across both models |
| `__tests__/api/sunday-school-servant-attendance.test.ts` | Servant-attendance authorization, validation, roster scope, and idempotent saves |

When you add a permission, add its denial cases too — a test that only proves
the happy path does not protect anything.

## Digital original-exam answer sheets

`/api/digital-exams` resolves the current database authorization context. Prep
servants and super admins configure, open, close, unlock, and release results.
Priests may monitor and manage exams. Active prep students access only
their own eligible original-exam attempts; mentor and Sunday School-only tags
grant no exam-monitoring access. Paper makeup workflows remain separate.

See [digital-exams.md](digital-exams.md) for eligibility, state controls,
private grades, free live-alert setup, and deployment verification.


## Contact book

`User.canAccessContactBook` is an independent per-user permission, defaulting
to `false` for every account. Super Admins use the existing Users page instead;
the Contact Book is hidden and denied for them even when this flag is set.
Other active accounts need this flag to read the names, emails, and phone
numbers of all app users
(including disabled directory entries). It grants no user-management or ministry
record access, and includes no separate child or family records.

`/dashboard/contact-book` and `GET /api/contact-book` resolve the current
`AuthorizationContext` from the database. Disabled accounts are always denied.
Super Admins are also denied. Other accounts need the explicit flag; JWT claims
alone cannot grant access.
The JWT flag only renders the navigation link and refreshes within the normal
session revalidation window. API revocation is immediate; the open directory
revalidates on focus, reconnect, and every minute and hides contacts on denial.

Only an active Super Admin without a Priest tag may change this flag via
`PUT /api/admin/users/[id]/contact-book-access`. View as writes and ordinary
profile-update attempts are rejected. Grants and revocations are recorded with
the actor and target in the same transaction as the update. The Users
configuration uses a checkbox within Access tags for non-super-admin targets;
Super Admins do not need this checkbox.

Deploy the additive `20261010120000_add_contact_book_access` migration explicitly
before deploying this code; builds never apply it. This follow-up changes no
database schema or stored permission grants.

## Confidential notes to priests

Confidential visitation notes remain separate from shared visitation records.
Active priests can read the confidential history; other authors can read only
their own submissions. Super Admin accounts cannot read these notes, including
notes they authored, accounts also carrying a Priest tag, and View as sessions.
The API checks current tags and impersonation before querying any note or child.
The visitation response exposes this restriction to hide the confidential history
and suppress its fetch. Super Admin accounts are excluded from new priest-note
notifications. Ordinary ministry editing permissions do not grant note access.

## Optional View as access

Super Admins can enable **Allow View as** in any account's Users → Edit → Access
tags section, regardless of role. `User.canUseViewAs` defaults to false.
The explicit grant is independent of ministry tags and role changes.
Existing Super Admin access still requires an active Super Admin tag.
Only active Super Admins may grant or revoke the permission through
`PUT /api/admin/users/[id]/view-as-access`; permission recipients cannot delegate it.
Grants and revocations are audited in the same transaction as the update.
Role-tag changes preserve the grant; revoke it with the separate View as checkbox.

Enabled accounts use Ctrl Q to start the existing 30-minute read-only preview.
The picker and session callback reload the actor's current permissions. Active
previews revalidate on every session request, so revocation or disabling the
actor ends access immediately. The navigation flag refreshes within the normal
one-minute session interval. Client session updates cannot grant permission.
The proxy continues blocking writes, and confidential priest notes are denied
in every View as session, including one started by a priest.

Apply `20261016171000_add_priest_view_as_access` before deploying this code.
No account is enabled automatically; grants are made individually on Users.
Allowing all roles reuses this existing field and needs no additional migration.


## Class lesson calendar feeds

The signed read-only endpoint `/api/public/lesson-calendar/[token]` allows phone
calendar apps to fetch a single class's lesson dates, titles and classroom without
browser cookies. A signed-in user requests their own scoped URL through
`POST /api/sunday-school/classes/[id]/lesson-calendar`. View as may not mint links.
Both routes re-derive class authority with `getSundaySchoolAccess` and
`canViewClass` using the class's academic year. Prep roles alone grant no access.
The public route also reloads the owner and requires the signed auth version,
an enabled account without a forced password change, an active class, and an
unexpired signature. Guardian contacts, child rosters, attendance, teacher names,
resource URLs and pastoral notes are never part of the feed. See
[the calendar runbook](sunday-school-mode.md#class-lesson-calendar-subscriptions).

## Child check-in responsibility

`/api/sunday-school/follow-up-assignments` reloads the current database principal
and Sunday School class scope for every read/write. During compatibility it
uses the active legacy academic-year staffing resolver. Class servants and
coordinators may assign or clear responsibility only within their own active
classes, and only to active direct class staffing in the same year. Super admins
may manage every class. Priests may read this feature but may not change these
assignments. A responsibility assignment never grants additional authority.
Disabled accounts are denied, and guardian contacts and private notes are not
returned. Tests cover stale JWT roles, out-of-scope classes, ended/disabled
staffing, transfer, old-year assignments, and priest write denial.


## Class birthday calendar feeds

Birthday subscriptions follow the class lesson feed access model described above.
`POST /api/sunday-school/classes/[id]/birthday-calendar` denies View as and checks
current account security and assignment-based `canViewClass` in the class’s year.
`GET /api/public/birthday-calendar/[token]` uses a separately signed, personal
class-scoped credential and repeats those account and scope checks on every fetch.
Only active children’s names and birthday occurrences are exported, without birth
years, ages, contacts, or other roster data. Birthday text actions fetch the
existing authorized child-detail endpoint on demand and use only `cellPhone`;
contact fields remain absent from the birthday summary and public calendar feeds.

### Child attendance QR requests

Attendance QR codes are separate from public roster/contact links. A child can
submit a full name without an account using one meeting's unguessable token.
The public route returns no roster, attendance, guardian or contact information
and can only queue a name request for exactly one unambiguous active child in
that class. A servant must confirm presence before an attendance record is
created. Unknown, duplicate and ambiguous names receive the same acknowledgement.
Only current class-serving staff or a super administrator can manage codes and
review requests; authority and the issuer's continuing authority are resolved
from current database state. Priests remain read-only for QR management.
See [QR attendance](qr-attendance.md) for the fixed Saturday/Sunday windows,
revocation, concurrency, source badges, and deployment steps.
