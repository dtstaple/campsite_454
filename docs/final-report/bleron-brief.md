# Final report brief — Bleron Balidemaj

Your section of the CIS 454 final report. Due **Friday Dec 12, 11:59 PM EST**.
Your section is graded **out of 90 points**, separately from the 40-point team report.
Your Jira story is **TM05-188**.
- **TM05-184 (team story metrics and hours logged)** is also yours this sprint.

---

## 1. What the evidence says you did

Pulled from the repo's git history and the Jira worklog API on 2026-12-05.
Your area of the project was **Docker and deployment**.

| Sprint | Stories you completed | Stories you rolled | Your commits | Hours you logged |
|---|---|---|---|---|
| 1 | 1 | 0 | 1 | 3.00 |
| 2 | 2 | 0 | 1 | 3.00 |
| 3 | 2 | 0 | 2 | 4.00 |
| 4 | 1 | 0 | 2 | 2.00 |
| 5 | 4 | 0 | 11 | 4.00 |
| 6 | 2 | 0 | 7 | 2.03 |
| 7 | 1 | 0 | 4 | 2.00 |
| 8 | 1 | 0 | 6 | 2.00 |
| 9 | 3 | 0 | 7 | 4.00 |
| 10 | 1 | 0 | 7 | 2.00 |
| 11 | 0 | 0 | 0 | 0.00 |
| 12 | 0 | 0 | 0 | 0.00 |
| **Total** | **18** | **0** | **48** | **28.03** |
| **Average per sprint** | **1.50** | **0.00** | **4.00** | **2.34** |

Team totals for comparison: 137 stories completed, 471 commits, 191.95 hours.

### Your Story Metrics table, ready to paste

The template asks for exactly these four numbers in section 2.x:

| | |
|---|---|
| Total Stories Complete | 18 |
| Total Stories Rolled | 0 |
| Average Stories Complete | 1.50 |
| Average Stories Rolled | 0.00 |

**On the zero.** No story in this project carries two sprints in its Jira sprint
field, which is the trace a rollover leaves. So the recorded rollover count is
genuinely zero across all twelve sprints. Say that plainly and add a sentence
explaining that the team re-cut unfinished work into new stories rather than
carrying the same story forward. A grader reading a bare `0` may assume it was
never tracked; a grader reading the explanation does not.

### The gap to close

You have logged **nothing for Sprint 11 or Sprint 12**. Neither has anyone else
except Davis. If you did work in those sprints — the demo, the poster, rehearsing,
report writing, anything — log it before Dec 12. Two of the four team rubric
categories are hours, so unlogged work is lost points for the whole team.

**Log the hours you actually worked.** Do not round to a figure that looks tidy and
do not invent one. Your commit counts above are a decent memory aid: find the sprint,
look at what you shipped, and put in the real number.

---

## 2. Finding your own Jira data

Paste this into Jira → Filters → Advanced search to list every story you completed:

```
project = TM05 AND assignee = currentUser() AND status = Done ORDER BY key ASC
```

And this to see every worklog entry you have made:

```
project = TM05 AND worklogAuthor = currentUser() ORDER BY key ASC
```

To log time: open the story → the `•••` menu → **Log work**. Set the date to when
you actually did it, not today.

---

## 3. What your section must contain

The template is `CIS454_FinalReportTemplate.docx`, section 2.x. The instructor's
rule is absolute: **a grader must assess every item from the document alone.** They
will not open Jira or GitHub. Paste code into the document; do not reference a file
path and expect anyone to go looking.

| Item | What is needed |
|---|---|
| Story metrics | Total complete, total rolled, average complete per sprint, average rolled per sprint |
| Hours | Total logged, average per sprint |
| Encapsulation | Code **you wrote**, pasted in, annotated with what it demonstrates |
| Abstraction | Same |
| Inheritance | Same |
| Polymorphism | Same |
| Coding standards | Several examples from **different files**, showing the standard applied |
| Unit testing | Your tests, pasted alongside the classes they exercise |

**If you have no evidence for an item, say so and explain why.** Stating it scores
above zero. Leaving it out scores zero. This is written into the assignment.

---

## 4. Getting your code evidence

Run the Claude Code prompt in `docs/final-report/PROMPT.md` from inside the repo.
It finds the code you personally wrote, by author, and drafts your section around
real excerpts. It will not invent your hours — you supply those from section 1.
