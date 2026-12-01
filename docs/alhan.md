# Alhan (hymns) ministry

Alhan groups are a third ministry area beside Servants Prep and Sunday School.
This covers classes and servant access. Attendance, lessons and UI are later work.
The behavior scoring policy is a draft in
[`alhan-behavior-policy.md`](alhan-behavior-policy.md). Don't implement scoring
until that page's decisions are agreed and recorded.

## Model

| Table | Purpose |
|---|---|
| `AlhanClass` | A group, bound to one `SundaySchoolYear` (name unique per year) |
| `AlhanEnrollment` | A child's membership in a group. References the **existing** `SundaySchoolChild`; ended rows are kept as history |
| `AlhanServantAssignment` | `SERVANT` or `LEADER` of one group; `classId = null` + `LEADER` is a **program-wide leader** |

- **No duplicate profiles.** Enrollment stores `childId`; identity, guardians
  (`SundaySchoolChildGuardian`) and the child's account are reused as-is. No
  Alhan route creates or edits a child.
- **Independent of Sunday School placement.** Alhan membership lives only in
  `AlhanEnrollment`. Enrolling or removing a child never reads or writes their
  Sunday School class or placement, and the reverse.
- A child is in at most one Alhan group per year (partial unique index, plus an
  API pre-check). A person has at most one active assignment per scope. Only a
  `LEADER` can hold the program-wide scope (`CHECK` constraint).

## Authority

Resolved by `getAlhanAccess` in `lib/alhan-access.ts`, **on every request, from
the database**. The session role is never trusted.

| Who | Can |
|---|---|
| `SUPER_ADMIN`, `PRIEST` (current role, enabled) | Everything, including appointing program leaders |
| Program leader | Create/archive groups; lead every group |
| Group leader | Edit their group, enroll/remove children, assign servants and leaders **in that group** |
| Group servant | See that group and its roster |
| Everyone else | Nothing (403) |

**Nothing existing confers Alhan access.** The resolver never reads
`SundaySchoolServantAssignment`, role tags, class placements or prep enrollment,
so a Sunday School coordinator, a `SERVANT_PREP`, or a mentor has no Alhan access
unless assigned. `__tests__/lib/alhan-access.test.ts` enforces this structurally:
its mocked Prisma has none of those models, so consulting them would throw.

Administration is the one role-derived power (`canAdministerAlhan`), needed to
bootstrap the first leaders. It matches Sunday School, where these roles oversee
everything, but is a separate helper so the two can diverge.

Assigning an Alhan servant does **not** grant the `SUNDAY_SCHOOL_SERVANT` tag
(unlike Sunday School assignments), so it cannot open Sunday School.

## Routes (`app/api/alhan/`)

| Route | Notes |
|---|---|
| `classes` GET/POST | List what you can see; create (admin / program leader) |
| `classes/[id]` GET/PATCH/DELETE | View; edit (leader); archive (admin / program leader) |
| `classes/[id]/children` GET/POST/DELETE | Roster; enroll / remove (leader of *that* group) |
| `children/search` | Find an existing child to enroll (leaders only) |
| `assignments` GET/POST/DELETE | Staff a group; program scope is admin-only |
| `assignable-servants` | Candidates (students and parents excluded) |

Responses carry names, grade level and photo only. **No guardian contact** is
returned; that stays behind `/api/sunday-school/children*`. A missing group and
a group you cannot see both return 403.

## Extending

Add authority by extending the assignment model, never a role. Destination
checks matter: enrolling or assigning requires authority over the target group,
not just the source.
