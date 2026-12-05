# Final report brief — Abdulrahman Shaalan

Your section of the CIS 454 final report. Due **Friday Dec 12, 11:59 PM EST**.
Your section is graded **out of 90 points**, separately from the 40-point team report.
Your Jira story is **TM05-189**.
- **TM05-192 (Sprint EC report)** is also yours this sprint.

---

## 1. What the evidence says you did

Pulled from the repo's git history and the Jira worklog API on 2026-12-05.
Your area of the project was **Django backend and auth**.

| Sprint | Your commits | Hours you have logged |
|---|---|---|
| 1 | 1 | 4.00 |
| 2 | 1 | 4.50 |
| 3 | 1 | 4.00 |
| 4 | 2 | 5.50 |
| 5 | 17 | 7.00 |
| 6 | 5 | 6.00 |
| 7 | 4 | 5.00 |
| 8 | 10 | 5.00 |
| 9 | 7 | 6.00 |
| 10 | 5 | 3.00 |
| 11 | 0 | 0.00 |
| 12 | 0 | 0.00 |

**Totals: 53 commits, 50.00 hours logged.**

Team total is 191.95 hours. Team commit total is 471.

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
