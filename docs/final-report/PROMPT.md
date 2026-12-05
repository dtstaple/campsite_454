# Claude Code prompt — draft your individual report section

Run this from inside the `campsite_454` repo on your own machine, with Claude Code.

Replace the two bracketed values on the first two lines with your own, then paste
the whole thing in.

---

```
My name is [YOUR FULL NAME] and my git author email(s) are [YOUR EMAIL].
Read docs/final-report/[your-slug]-brief.md first — it has my commit counts and
logged hours per sprint, and the rubric I am being graded against.

Goal: draft my individual section of the CIS 454 final report, section 2.x of
CIS454_FinalReportTemplate.docx. It is graded out of 90 points.

Hard rule from the instructor: a grader assesses every item from the document
alone. They will not open Jira or GitHub. Every code sample must be pasted into
the document in full, with annotation explaining what it demonstrates. A file
path is not evidence.

Do NOT invent or estimate my hours. The brief has what I have logged. If a number
is missing, leave a clearly marked blank for me to fill — never guess it.

1. FIND MY CODE. Use git to list the files I personally authored or substantially
   changed:
     git log --author="[YOUR EMAIL]" --name-only --pretty=format: | sort | uniq -c | sort -rn | head -40
   Then for the top files, confirm how much of the current file is mine:
     git blame --line-porcelain <file> | grep "^author-mail" | sort | uniq -c | sort -rn
   Report what you find before drafting. If my authorship is thin in a file, say so
   rather than claiming it.

2. FIND THE BEST EVIDENCE for each rubric item, drawn only from code I wrote:
   - Encapsulation: private/protected state with controlled access
   - Abstraction: an abstract base class, interface, or ABC and what it hides
   - Inheritance: a subclass and what it reuses or overrides from its parent
   - Polymorphism: one call site, several concrete types answering it
   - Coding standards: several short excerpts from DIFFERENT files showing the
     project's conventions applied — naming, docstrings, type hints, lint config
   - Unit testing: my tests, with the class each one exercises

   For each, report the file, the line range, and one sentence on why it is the
   strongest example I have. If I genuinely have no example of one of these,
   say so plainly — I need to state that in the report, with a reason, because
   saying so scores above zero and omitting it scores zero.

3. DRAFT the section as docs/final-report/[your-slug]-section.md:
   - Heading with my name
   - Story metrics table and hours table, with blanks where the brief has none
   - One subsection per rubric item
   - Each code sample pasted in a fenced block, kept short enough to read, with
     two or three sentences underneath saying exactly what it demonstrates
   - Where I have no evidence, a short honest paragraph saying so and why

4. VERIFY before you finish:
   - Every code block you pasted actually exists in the repo at that path
   - Every file you cite has real authorship from me
   - No placeholder text, no lorem, no "TODO"
   - Tell me honestly which rubric items are weak and which are strong

5. COMMIT IT. The section is your own work, so commit it under your own git
   identity. `main` is protected (two checks plus a review), so push a branch
   and open a PR for Davis to merge:

     git checkout -b report-[your-slug]
     git add docs/final-report/[your-slug]-section.md
     git commit -m "Add [YOUR NAME] individual report section"
     git push -u origin report-[your-slug]
     gh pr create --fill

   Commit ONLY your own section file. Do not touch anyone else's, and do not
   commit any change to the application code.

Show me the draft and what you found before you commit, not after.
```

---

## After the draft

1. Read it. It is your section with your name on it — check every claim is true.
2. Fill in any blank the draft left for your hours.
3. Log any missing hours in Jira, on the real stories, with the real dates.
4. Tell Davis it is ready so he can assemble the PDF.
