# Alhan behavior scoring policy

> **Status: draft, waiting for service-team agreement (SMM-119).**
> Every question in [Decisions needed](#decisions-needed) now has a proposed
> answer (2026-11-30). Do not implement scoring until the service team agrees
> and each "Proposed" is changed to "Agreed" with the date and who agreed.
> Do not fill in deduction values or exception rules during implementation.

A one-page summary for the service team to approve is in
[`alhan-behavior-policy-summary.md`](alhan-behavior-policy-summary.md).

This page records how Alhan behavior scores work: what is already confirmed,
worked examples, and the questions the service team still has to answer.

## Confirmed rules

1. **Monthly score.** Each child starts every month at **100** behavior points.
2. **Deductions.** Documented incidents deduct points, whether they happen inside
   or outside class.
3. **Who enters incidents.** Only Alhan servants enter incidents. When someone
   else reports an incident (a priest, another servant, a parent), an Alhan
   servant enters it on their behalf.
4. **Review.** Alhan leaders review and finalize each child's monthly result.
5. **Altar serving.** A finalized score **below 80** restricts the child from
   serving at the altar during Asheya for the **following** month. A score of
   **exactly 80 qualifies**.
6. **Participation is separate.** Participation is tracked on its own and never
   affects altar-serving eligibility.
7. **Only boys serve at the altar.** This is not up for discussion. Girls are
   in Alhan and are scored the same way: their incidents and monthly results
   are tracked and their parents see them, but the app never shows a serving
   decision for them. If a child's gender isn't recorded (the field is
   optional), the app shows "gender not recorded" and makes no serving
   decision until someone fills it in. It never guesses.
8. **What parents see.** Parents see, for their own children only: reviewed
   incidents, their deductions, and finalized monthly results. They do not see
   unreviewed incidents.

## Worked examples

Deduction values are not agreed yet, so these examples use total points
deducted in the month.

| Child | Total deducted in October | Finalized October score | Altar serving at Asheya in November |
|---|---|---|---|
| A | 0 (no incidents) | **100** | Allowed |
| B | 20 | **80** | Allowed. Exactly 80 qualifies. |
| C | 21 | **79** | Restricted for all of November |

With the proposed levels from question 1 (minor 5, moderate 10, serious 25):

| Child | October incidents | Points deducted | Finalized October score | Altar serving at Asheya in November |
|---|---|---|---|---|
| D | None | 0 | **100** | Allowed |
| E | 4 minor | 20 | **80** | Allowed. Exactly 80 qualifies. |
| F | 1 moderate + 2 minor | 20 | **80** | Allowed |
| G | 5 minor | 25 | **75** | Restricted |
| H | 1 serious | 25 | **75** | Restricted. One serious incident is enough. |

With these values a score of exactly 79 can't occur. Child C above shows how
79 is treated, and it applies directly if the alternative 3 / 7 / 21 values
are chosen.

An incident rejected in review doesn't count (question 2):

| Child | October incidents entered | Leader's review | Finalized October score | Altar serving at Asheya in November |
|---|---|---|---|---|
| J | 1 moderate + 4 minor | Rejects the moderate incident | **80** (it would have been 70) | Allowed |
| K | 1 serious | Lowers it to moderate | **90** (it would have been 75) | Allowed |

## Decisions needed

Write each agreed answer under its question, with the date and who agreed.

### 1. Incident categories and deductions

What categories of incident are there, and how many points does each one
deduct? Is each deduction fixed, or can the servant choose within a range?

> **Proposed (2026-11-30), waiting for service-team agreement:** three levels,
> each with a **fixed** deduction, so every servant scores the same incident
> the same way.

| Level | Points | Test | Examples |
|---|---|---|---|
| **Minor** | 5 | Disrupts, but a reminder fixes it | Talking, joking or playing while hymns are taught or sung; using a phone after being told to put it away; refusing to participate after a reminder; arriving disruptively or wandering around the room |
| **Moderate** | 10 | Disrespect, or ignoring a warning | Talking back to or mocking a servant; leaving class, the church or the building without permission; misbehaving during the liturgy or Asheya; mocking or excluding another child; a minor behavior that continues after the child was told it would be recorded |
| **Serious** | 25 | Harm, or disrespect toward what's holy | Hitting, pushing or hurting another child; bullying (repeated or targeted, including online); misbehavior at the altar or in the sanctuary, or mishandling sacred items; damaging or stealing church property; lying to a servant about something serious |

Rules for applying the levels:

1. **Reminder first, for minor incidents only.** A minor behavior is recorded
   only if it continues after one reminder. Moderate and serious incidents are
   recorded right away.
2. **One recorded incident per event.** Behavior that continues through a
   session is one incident that escalates to moderate, not several minor ones.
3. **Where it happened can raise the level.** Behavior that would be minor in
   class counts as moderate during the liturgy or Asheya, and serious at the
   altar.
4. **When unsure, record the lower level** and explain why in the description.
   The leader can adjust it in review (see question 2).
5. **"Outside class" means church activities**, such as the liturgy, Asheya,
   trips and events. It does not include behavior at school or at home.

How this plays out in a month (Alhan meets 4 or 5 times a month, and
incidents at church services also count):

- **Minor:** 4 are fine (80). The 5th means restriction (75).
- **Moderate:** 2 are fine (80). The 3rd means restriction (70).
- **Serious:** one alone means restriction (75).

With these values every score is a multiple of 5, so the first score below the
line is 75, not 79.

**Alternative still under consideration: 3 / 7 / 21.** Values that aren't
round numbers let scores move in smaller steps (every score from 88 down is
possible) instead of in blocks of 5. Under 3 / 7 / 21, 7 minor, 3 moderate or
1 serious incident each give 79 and mean restriction.

### 2. Correcting and rejecting incidents

- Can a servant edit or withdraw an incident they entered? Until when (before
  review, or never once entered)?
- Can a leader reject an incident in review? Does a rejected incident stay on
  record (hidden from parents) or get deleted?
- Can a leader change an incident's deduction in review, or only accept or
  reject it?
- Does a correction need a written reason?

> **Proposed (2026-11-30), waiting for service-team agreement:**

| Who | Can do what | When |
|---|---|---|
| **Servant who entered it** | Edit or withdraw it | Until a leader reviews it |
| **Other servants** | Nothing. Servants can change only their own incidents. | Any time |
| **Leader** | Accept it, change its level, or reject it | During the monthly review |
| **Nobody** | Edit an incident directly | After the month is finalized (see question 6) |

- **Reasons are optional.** A leader may add a reason when rejecting an
  incident or changing its level, but doesn't have to.
- **Rejected incidents are kept, not deleted.** They don't count toward the
  score and parents never see them, but they stay on record in case anyone asks
  later.
- **Parents see only the final version.** If a leader lowers an incident from
  moderate to minor, the parent sees a minor incident and 5 points, not the
  history.

### 3. Deductions beyond 100

If a month's deductions add up to more than 100, does the score stop at 0 or
go negative? Eligibility is the same either way, but parents see the number.

> **Proposed (2026-11-30), waiting for service-team agreement:** the score
> **stops at 0** and never goes negative, so scores always read as 0–100.
> Every incident still appears on the child's record for that month, including
> the ones beyond 0. With 5 / 10 / 25 this takes 5 serious, 11 moderate or 21
> minor incidents in one month, which would be handled with the priest and the
> parents rather than through the score.

### 4. Serving exceptions

Can a leader let a child below 80 serve anyway?

- If yes: who can grant it (group leader, program leader, priest), does it
  need a written reason, and can parents see it?
- If no: is there any other appeal process?

> **Proposed (2026-11-30), waiting for service-team agreement:** only the
> **priest** can grant a serving exception, and every exception needs a
> **written reason**. Alhan leaders, including program leaders, cannot grant
> exceptions. Unfair incidents are fixed in review (question 2). An exception
> is for a child whose incidents were fair but who the priest decides may serve
> anyway, so it overrides the rule rather than correcting a mistake.
>
> - **Parents see** that the priest granted an exception, but not the written
>   reason, which may include things not meant for parents.
> - **An exception covers the whole following month**, matching how restriction
>   works. If the priest wants only a single occasion, they tell the servants
>   directly, outside the app.

### 5. Month boundaries and time zone

Proposed: calendar months (1st to last day) in the church's time zone,
`America/New_York`, which the app already uses for church dates. An incident
counts toward the month it **happened**, not the month it was entered.

> **Proposed (2026-11-30), waiting for service-team agreement:** as above.
> Months are calendar months (the 1st to the last day) in church time,
> `America/New_York`, regardless of the servant's device time zone. For
> example, an incident at 11:30 pm on October 31 counts toward October, even if
> it's entered on November 2 (as long as October isn't finalized yet; see
> question 6).

### 6. Late reports and corrections after finalizing

What happens when an incident from a month that has already been finalized is
reported, or a finalized result turns out to be wrong? For example:

- reopen and refinalize that month (which may change eligibility already
  announced), or
- count it in the current month instead, or
- don't count it.

Is there a deadline after which a month can no longer change?

> **Proposed (2026-11-30), waiting for service-team agreement:** a child is
> never newly restricted after the fact, but a mistake against them can still
> be fixed.

- **Late reports count toward the current month.** An incident reported after
  its month is finalized is recorded with the date it happened, marked as
  reported late, and counts toward the month that is still open. For example, an
  October incident reported on November 10, after October was finalized,
  counts toward November.
- **Finalized months can only be reopened in the child's favor.** If a leader
  finds a finalized incident was wrong, they can reopen the month to remove it
  or lower its level and finalize again, which can restore serving. Reopening
  can never add an incident or raise a level.
- **Deadline:** a finalized month can be reopened only until the end of the
  following month. October can be corrected until November 30, and after that
  it's closed for good.

### 7. Missing reviews

If leaders have not finalized a child's month when the next month begins, can
the child serve?

- allowed until reviewed, or
- restricted until reviewed, or
- use the unreviewed score in the meantime.

Is there a review deadline (for example, by the first Asheya of the month)?

> **Proposed (2026-11-30), waiting for service-team agreement:**

- **Allowed until reviewed.** A child whose month isn't finalized yet may
  serve, because a late review isn't the child's fault. Once the month is
  finalized, the result applies from that point on, never retroactively
  (consistent with question 6).
- **Review deadline:** leaders finalize each month **before the first Asheya
  of the following month**, which keeps "allowed until reviewed" from becoming
  a loophole.
- **Reminders:** the app should remind leaders as the deadline approaches.

### 8. Newly enrolled children

- A child who joins mid-month: do they start at 100 for that month?
- Can a child serve in their first month, before any month has been finalized?
- What happens to the score of a child who moves groups or leaves mid-month?

> **Proposed (2026-11-30), waiting for service-team agreement:**

- **New children wait a month.** A child joining Alhan for the first time is
  scored from the day they join, but can't serve in the month they join or the
  following month. For example, Mina joins on October 15 (or October 1):
  - **October:** tracked from the day he joins, finalized and shown to his
    parents. He doesn't serve.
  - **November:** he doesn't serve, even if October was 100. November is
    tracked as usual.
  - **December:** he can serve if his finalized November score is 80 or more.
- **Moving up a year is not joining.** A child continuing into the next Sunday
  School year's class is not a new child and doesn't wait.
- **Leaving mid-month:** no result is finalized for that month, and the
  child's history (past months, incidents, finalized results) is kept.
- **Leaving and rejoining in the same month:** the child keeps the same score
  for that month rather than starting again at 100, so leaving and rejoining
  can't wipe out incidents.
- **A new Sunday School year doesn't reset the score.** Scores already reset to
  100 on the 1st of every month, and that's the only reset. The Sunday School
  year has no fixed start date and Alhan meets all year, including summer, so a
  child keeps one score per calendar month even when the new year starts
  partway through it. For example, if the year starts on September 14 and Mark
  moves from the 7th/8th class to the high school class:
  - incidents from September 1–13 (7th/8th class) and September 14–30 (high
    school class) count toward the same September score;
  - the **high school class leader** finalizes September, because that's
    where Mark is at the end of the month. The 7th/8th class leader can still
    see the incidents from their part of the month;
  - October starts at 100 as usual, and serving continues with no gap: August
    decides September, and September decides October.
- **Moving groups mid-month for any other reason** works the same way: one
  score for the month, finalized by the leader of the group the child is in at
  the end of the month.

### 9. What parents see in an incident

Does the parent view show the description written by the servant, who
entered or reported the incident, or only the category and deduction?

> **Proposed (2026-11-30), waiting for service-team agreement:** parents see
> each reviewed incident's **date, where it happened, level, points and the
> servant's description**. They do **not** see who entered or reported it.

- The description is what tells a parent what to talk to their child about.
- Hiding names protects servants, many of whom are young. A parent who
  disagrees goes to the leader, who can share more if appropriate.
- Servants write knowing parents will read it, so descriptions should be
  factual and calm: what happened, not opinions about the child. Tell servants
  this when scoring is rolled out.
