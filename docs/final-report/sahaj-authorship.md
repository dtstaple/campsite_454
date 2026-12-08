# Code you actually wrote — Sahaj Soni

Measured with `git blame` across the whole history on 2026-12-05, at commit `1dfbc03`.
"Yours" means lines currently in the file whose last author is you.

Use this to pick evidence for your individual report section. **Only use files where
your share is high** — a grader can check, and claiming code someone else wrote is
worse than having a thin section.

## Files with real authorship from you

| File | Your lines | Total | Your share |
|---|---|---|---|
| `frontend/src/map/popups.ts` | 138 | 185 | 74% |
| `frontend/src/pages/SharedPlan.tsx` | 137 | 137 | 100% |
| `tests/test_plan_share.py` | 135 | 135 | 100% |
| `frontend/src/trails/TrailPanel.tsx` | 124 | 776 | 15% |
| `frontend/src/map/layers.ts` | 123 | 337 | 36% |
| `frontend/src/plans/ShareLink.tsx` | 106 | 106 | 100% |
| `frontend/src/input/TouchTips.tsx` | 102 | 102 | 100% |
| `frontend/src/regions.ts` | 89 | 117 | 76% |
| `frontend/src/input/touch.ts` | 87 | 87 | 100% |
| `frontend/tests/touch.test.ts` | 68 | 68 | 100% |
| `frontend/tests/breakpoints.test.ts` | 66 | 69 | 95% |
| `backend/planning/share_views.py` | 59 | 59 | 100% |
| `frontend/src/layout/breakpoints.ts` | 48 | 49 | 97% |
| `frontend/src/pages/Discover.tsx` | 45 | 735 | 6% |
| `frontend/src/plans/api.ts` | 38 | 180 | 21% |

## Where your strongest evidence is, item by item

### Encapsulation

**MODERATE**

`frontend/src/input/touch.ts` (87 lines, all yours) — module-scoped helpers stay unexported, only the public surface leaves the module. Show an unexported function next to the exported one.

### Abstraction

**STRONG**

`interface TipNode` and `interface Box` in `touch.ts`, `interface Region` in `regions.ts`. Each names a shape callers depend on without knowing the implementation.

### Inheritance

**NONE — and here is exactly what to write**

I searched every file you substantially own. There is no `class`, `extends` or
`implements` anywhere in your code. That is not a mistake: React function
components and TypeScript interfaces are the correct idiom for the frontend, and
`tests/test_plan_share.py` is pytest's function-and-fixture style rather than
`unittest.TestCase` subclasses.

So do not leave the heading empty. Paste something like this, in your own words,
and show the two interfaces named in it:

> My contribution to CampSite was the frontend and the plan-sharing endpoints. I
> did not write class inheritance, because neither area uses it. React components
> in this project are functions composed together rather than a class hierarchy,
> and my Python work (`backend/planning/share_views.py`, `tests/test_plan_share.py`)
> uses Django REST Framework's function-based views and pytest's fixture style,
> neither of which subclasses anything.
>
> Where a class hierarchy would supply a contract, I used TypeScript interfaces
> instead. `TipNode` in `frontend/src/input/touch.ts` and `Region` in
> `frontend/src/regions.ts` each define a shape that several concrete values
> satisfy, which is the same substitutability an abstract base class provides,
> enforced by the compiler rather than at runtime.
>
> The project's inheritance lives in the Django models and serializers and in the
> scoring engine's abstract base classes, which other team members wrote.

This is the difference between scoring above zero and scoring zero. Naming the
gap and explaining it is what the assignment asks for.

### Polymorphism

**MODERATE**

`frontend/src/map/popups.ts` (138 of 185 lines yours) and `layers.ts` — one render path handling several feature types. Show the call site and the varying types it accepts.

### Coding standards

**STRONG**

`frontend/src/input/touch.ts`, `frontend/src/layout/breakpoints.ts` (48 of 49 yours), `frontend/src/pages/SharedPlan.tsx` (137 lines, all yours). Three files.

### Unit testing

**STRONG**

`tests/test_plan_share.py` (135 lines, all yours, Python), `frontend/tests/touch.test.ts` (68 lines, all yours), `frontend/tests/breakpoints.test.ts` (66 of 69).

---

Every claim above comes from the repo at `1dfbc03`. Open the file, read it, and only
use it if you recognise it as your work. If something here looks wrong, trust yourself
over this document.
