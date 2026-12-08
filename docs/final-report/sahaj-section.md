# 2.4 Sahaj Soni

**Role:** React frontend and MapLibre map. My work covered the map popups, the region
shortcuts, the phone/tablet/desktop layout breakpoints, touch input (tap-to-preview and
tap-for-tooltip on phones), and the shareable read-only trip plan link (TM05-172), which
was the one feature where I also wrote the Django view and its pytest suite.

Every code sample below is pasted from the repository as it stands on `main`, and every
one was written by me unless a note under it says otherwise. Authorship was checked line by
line with `git blame`.

---

## 2.4.1 Story metrics

| Metric | Value |
|---|---|
| Total stories completed | **17** |
| Total stories rolled over | **0** |
| Average stories completed per sprint | **1.42** (17 ÷ 12) |
| Average stories rolled over per sprint | **0.00** (0 ÷ 12) |

These counts cover every TM05 story assigned to me in Jira (pulled 2026-12-06). Here is
where each one finished:

| Sprint | Completed | Rolled over | Stories completed |
|---|---|---|---|
| 1 | 1 | 0 | TM05-11 React + Vite app with a MapLibre map shell |
| 2 | 1 | 0 | TM05-23 Improve map usability and add feature details |
| 3 | 2 | 0 | TM05-30 Make trails and water clickable; TM05-31 Region shortcuts |
| 4 | 3 | 0 | TM05-47 Show the score on the map; TM05-48 Colour campsites by score; TM05-51 Sprint 4 Report |
| 5 | 0 | 0 | — |
| 6 | 3 | 0 | TM05-72 Make map marker colours match campsite scores; TM05-116 Midterm presentation: retrospective slides; TM05-117 Fix issues found testing on a real iPhone |
| 7 | 1 | 0 | TM05-121 Compare trails side by side |
| 8 | 3 | 0 | TM05-151 Viewshed from any point on the map; TM05-152 Terrain along the route profile; TM05-154 Sprint 8 Report |
| 9 | 2 | 0 | TM05-130 One set of breakpoints, and a tablet layout; TM05-131 Tap targets, and nothing hidden behind hover |
| 10 | 1 | 0 | TM05-172 Shareable trip plan links |
| 11 | 0 | 0 | — |
| 12 | 0 | 0 | — (TM05-190, writing this report, is still in progress in the current sprint) |
| **Total** | **17** | **0** | |

**What the numbers show.**

- **Completed.** Fourteen of the 17 are feature stories, and three are team duties (the
  Sprint 4 and Sprint 8 reports, and the midterm retrospective slides). The work was
  spread over the term rather than bunched: 10 of the 12 sprints closed at least one of my
  stories, and no sprint closed more than three. The busiest sprints (4, 6 and 8, three
  stories each) were sprints where I also had a team duty alongside my feature work.
- **Rolled over: zero.** Jira records every sprint a story was in, so a rollover leaves
  two or more sprints in that field. None of my 17 stories has more than one: each was
  finished in the sprint it was planned in. The zero is a recorded result, not a
  missing number.
- **Averages.** 1.42 stories completed per sprint over 12 sprints, and 0.00 rolled over.
  Counting only the 10 sprints where I closed a story, it is 1.7 per sprint. Together
  these show a steady, predictable pace: each of my 17 stories was finished in the sprint
  it was planned in.

## 2.4.2 Hours logged

Hours as logged in Jira (worklog API, pulled 2026-12-05; Sprint 12 updated afterwards),
with my commits per sprint alongside for context.

| Sprint | Commits | Hours logged |
|---|---|---|
| 1 | 1 | 4.00 |
| 2 | 1 | 2.00 |
| 3 | 3 | 3.50 |
| 4 | 8 | 3.50 |
| 5 | 2 | 2.00 |
| 6 | 5 | 5.00 |
| 7 | 3 | 2.00 |
| 8 | 7 | 3.50 |
| 9 | 8 | 3.50 |
| 10 | 4 | 2.50 |
| 11 | 0 | 0.00 |
| 12 | 0 | 1.50 |
| **Total** | **42** | **33.00** |

**Total hours logged:** **33.00 hours** across 12 sprints.

**Average hours per sprint:** 33.00 ÷ 12 sprints = **2.75 hours**

**What the numbers show.** My hours were steady rather than concentrated: every sprint
from 1 to 10 has between 2.00 and 5.00 hours logged, with the most in Sprint 6 (5.00
hours, when I completed three stories including the midterm retrospective slides). That
consistency matches the story metrics in 2.4.1: work spread evenly across the term, with
nothing rolled over. Commits and hours do not track each other closely: Sprints 4 and 9
each had 8 commits with 3.50 hours logged, while Sprint 1 had a single commit with 4.00
hours. A commit count measures how the work was split up, not how long it took.

---

## 2.4.3 Encapsulation

TypeScript modules and React components do not use `private` keywords the way a Java class
does. Encapsulation is done two ways instead: a component's state lives in a closure that
nothing outside can reach, and a module only exports the names it means to be public.
I used both.

**Example 1 — `frontend/src/plans/ShareLink.tsx` (106 of 106 lines mine).** The share
button on a saved trip plan.

```tsx
export default function ShareLink({ session, planId }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // Keyed by plan in PlanBuilder, so this runs once per plan with fresh state.
    let live = true;
    getPlan(session, planId)
      .then((plan) => live && setToken(plan.share_token ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [session, planId]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await action();
    } catch (error) {
      setNote((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
```

`token`, `busy` and `note` are private state: no parent component and no other module can
read or set them. The only way any action changes them is through `run()`, which enforces
one rule in one place — the buttons are disabled while a request is in flight, any old
message is cleared, an error becomes a visible message, and `busy` is always reset in
`finally`. Both the "Share link" and "Stop sharing" buttons go through `run()`, so neither
can leave the component stuck in a busy state. The `live` flag is also private: it stops a
late network reply from writing into a component that has already closed.

**Example 2 — `frontend/src/map/popups.ts` (138 of 185 lines mine).** These helpers build
the popup HTML for every clickable map feature, and none of them is exported:

```ts
/**
 * Metres under a kilometre, otherwise kilometres with miles alongside. The data is
 * metric, but US trail signage and guidebooks give distances in miles.
 */
function formatLength(metres: number): string {
  if (metres < 1000) return `${Math.round(metres)} m`;
  const km = (metres / 1000).toFixed(1);
  const miles = (metres / METRES_PER_MILE).toFixed(1);
  return `${km} km (${miles} mi)`;
}

function isMissing(value: unknown): boolean {
  return value === null || value === undefined;
}

function row(label: string, value: string, unknown: boolean, numeric = false): string {
  const classes = [unknown ? "unknown" : "", numeric && !unknown ? "numeric" : ""]
    .filter(Boolean)
    .join(" ");
  return `<dt>${label}</dt><dd${classes ? ` class="${classes}"` : ""}>${escapeHtml(value)}</dd>`;
}

function popup(eyebrow: string, title: string, rows: string[]): string {
  return `
    <div class="popup">
      <div class="popup-eyebrow">${eyebrow}</div>
      <h3 class="popup-title">${escapeHtml(title)}</h3>
      <dl>
        ${rows.join("\n        ")}
      </dl>
    </div>`;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
}
```

The rest of the app can only reach these through one exported entry point, so it cannot
build popup HTML without going through `escapeHtml`. That matters because feature names
come from OpenStreetMap and Recreation.gov, which are outside our control: hiding the
string-building helpers means no caller can skip the escaping and put raw external text
into the page. (Davis Stapleton later changed the exported entry point to return a DOM node
for a React portal. The hidden helpers above are mine and were not changed.)

**Example 3 — `frontend/src/viewshed/here.ts` (116 of 116 lines mine).** A class with
private state. On a phone, pressing and holding a point on the map asks "What can I see
from here?" (TM05-151). Telling a long press apart from a tap, a drag or a pinch is done
by this class:

```ts
/** How long a finger must rest, and how far it may drift, before a press is a long press. */
export const LONG_PRESS_MS = 550;
export const LONG_PRESS_MOVE_PX = 10;
```

```ts
/**
 * Long-press detection for touch, without timers of its own so it can be tested: the
 * component calls start/move/end and runs `fire` when `due()` says so. A second finger,
 * a drag beyond LONG_PRESS_MOVE_PX, or lifting early cancels it.
 */
export class LongPress {
  private origin: { x: number; y: number } | null = null;
  private startedAt = 0;

  start(x: number, y: number, now: number, touches = 1): void {
    this.origin = touches === 1 ? { x, y } : null;
    this.startedAt = now;
  }

  move(x: number, y: number, touches = 1): void {
    if (!this.origin) return;
    if (touches !== 1 || Math.hypot(x - this.origin.x, y - this.origin.y) > LONG_PRESS_MOVE_PX) {
      this.origin = null;
    }
  }

  cancel(): void {
    this.origin = null;
  }

  /** True once, when the press has been held long enough; it then resets. */
  due(now: number): boolean {
    if (!this.origin || now - this.startedAt < LONG_PRESS_MS) return false;
    this.origin = null;
    return true;
  }
}
```

This is encapsulation in the classic object-oriented form. The two fields, `origin` (where
the finger went down) and `startedAt` (when), are declared `private`, so the TypeScript
compiler rejects any code outside the class that tries to read or change them. The only
way to change the state is through the four public methods, and each one keeps the rules
true:

- `start()` refuses to begin a press with two fingers down (a pinch is a zoom, not a press).
- `move()` cancels the press if the finger drifts more than 10 px or a second finger lands.
- `cancel()` is called when the finger lifts early.
- `due()` reports `true` **once** and then resets itself, so one long press can never open
  the viewshed twice.

The map component (`ViewHere.tsx`, also mine) only creates a `LongPress` and calls these
methods from its touch handlers:

```tsx
    const press = new LongPress();
    let timer: number | undefined;
    let pressedAt: maplibregl.LngLat | null = null;
    const clear = () => {
      press.cancel();
      window.clearTimeout(timer);
    };
```

It cannot put the press into an impossible state, such as "due" with no finger down,
because it has no access to the fields. Keeping the state private also made the class easy
to test, because the test passes in the time (`now`) instead of waiting for a real clock
(see 2.4.8(d)).

---

## 2.4.4 Abstraction

**Example 1 — `frontend/src/input/touch.ts` (87 of 87 lines mine).** On a phone there is no
hover, so tapping something with a tooltip should show the tooltip, but tapping a button
should just press the button. This file makes that decision without knowing anything about
the DOM:

```ts
/** One element from a tap's target up through its ancestors, as tipFor() needs it. */
export interface TipNode {
  /** Its `title` attribute, or an SVG element's <title> child. */
  title: string | null;
  /** A button, link, field or label: a tap on it does something. */
  interactive: boolean;
  disabled: boolean;
}

/**
 * Which element's tooltip a touch tap shows: the index into `chain` (the tapped element
 * first, then its ancestors), or -1 for none. An enabled control's tap does what the
 * control does, so neither it nor anything inside it pops a tip; a disabled control says
 * why it is disabled.
 */
export function tipFor(chain: readonly TipNode[]): number {
  if (chain.some((node) => node.interactive && !node.disabled)) return -1;
  return chain.findIndex((node) => Boolean(node.title?.trim()));
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where the tip bubble goes: centred above the tapped element, or below it when there is
 * no room above, and always `margin` px inside the viewport.
 */
export function placeTip(
  anchor: Box,
  tip: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = 8,
  margin = 8,
): { left: number; top: number; below: boolean } {
  const centred = anchor.left + anchor.width / 2 - tip.width / 2;
  const maxLeft = Math.max(margin, viewport.width - margin - tip.width);
  const left = Math.min(Math.max(centred, margin), maxLeft);
  const above = anchor.top - gap - tip.height;
  const below = above < margin;
  const top = below
    ? Math.min(anchor.top + anchor.height + gap, viewport.height - margin - tip.height)
    : above;
  return { left: Math.round(left), top: Math.round(top), below };
}
```

`TipNode` and `Box` are interfaces that describe only what the logic needs: a title, whether
the thing is a control, whether it is disabled, and a rectangle. Everything else about the
browser is left out — elements, `getAttribute`, SVG `<title>` children, `getBoundingClientRect`.
Because of that, `tipFor` and `placeTip` are pure functions that can be unit tested in
Node with no browser (see 2.4.8). The component that touches the real DOM turns each element
into a `TipNode` and hands it over (shown in 2.4.6).

**Example 2 — `frontend/src/regions.ts` (the functions below are mine).** The region
shortcuts ("Adirondacks", "White Mountains") have to move the map camera.

```ts
/**
 * Where a shortcut to `region` should land: the box fitted to the current viewport,
 * then clamped up to MIN_REGION_ZOOM. cameraForBounds can return undefined when the
 * container has no size yet, so the centre at the minimum zoom is the fallback.
 */
export function regionCamera(
  map: maplibregl.Map,
  region: Region,
): { center: maplibregl.LngLatLike; zoom: number } {
  const [west, south, east, north] = region.bbox;
  const fitted = map.cameraForBounds([
    [west, south],
    [east, north],
  ]);
  return {
    center: fitted?.center ?? bboxCenter(region.bbox),
    zoom: Math.max(fitted?.zoom ?? MIN_REGION_ZOOM, MIN_REGION_ZOOM),
  };
}

/**
 * The region whose box contains this point, if any -- which is how the panel knows
 * which shortcut is "current". The boxes do not overlap, so there is at most one.
 */
export function regionAt([lon, lat]: [number, number]): Region | undefined {
  return REGIONS.find(
    ({ bbox: [west, south, east, north] }) =>
      lon >= west && lon <= east && lat >= south && lat <= north,
  );
}
```

The map page calls this as one line, `current.flyTo(regionCamera(current, region))`, and
never deals with the details hidden inside: fitting a bounding box to the viewport, MapLibre
returning `undefined` before the map container has a size, and the minimum-zoom clamp. The
clamp exists because at the zoom that fits the Adirondacks exactly, trails and water are
hidden, so arriving there would show an empty map. If the camera rule changes, only this
function changes.

---

## 2.4.5 Inheritance

My code uses inheritance in both languages of the project: a TypeScript subclass of the
built-in `Error` class, a Python subclass of Django's `Migration` class, and the DOM's
`Element` class hierarchy, which my touch code works across. Each example below shows
what the subclass inherits, what it adds or overrides, and why inheriting was the right
choice there.

**Example 1 — `ViewshedError extends Error`, in `frontend/src/viewshed/here.ts` (116 of 116
lines mine).**

```ts
export class ViewshedError extends Error {}
```

`ViewshedError` is a subclass of JavaScript's built-in `Error`. It adds no members of its
own: it inherits the constructor, `message` and the stack trace from `Error`. The point of
the subclass is its **type**. The request function throws it only for failures it has
already turned into a sentence a hiker can read:

```ts
export async function fetchPointViewshed(
  apiBase: string,
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<PointViewshed> {
  let response: Response;
  try {
    response = await fetch(viewshedUrl(apiBase, lat, lon), { signal });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ViewshedError("Couldn't reach the server. Check your connection and try again.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ViewshedError(errorMessage(response.status, body));
  }
  return (await response.json()) as PointViewshed;
}
```

The map component (`ViewHere.tsx`, 233 of 233 lines mine) catches whatever was thrown and
uses the subclass to decide what to show:

```tsx
      .catch((error) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ViewshedError ? error.message : String(error);
        setView({ status: "error", place, message });
      });
```

Because `ViewshedError` **is an** `Error`, it can be thrown, caught and rejected anywhere an
`Error` can, and it carries a `message` without my writing one. Because it is also its own
type, `instanceof ViewshedError` tells the component that the message was written for the
user and can be shown as it is. Anything else that was thrown (a programming error, say)
is not a `ViewshedError`, so it is shown in its raw form through `String(error)`. The unit test in 2.4.8(d) checks that a server failure
really arrives as a `ViewshedError`.

**Example 2 — a Django migration, `backend/planning/migrations/0007_trip_plan_share_token.py`
(15 of 15 lines mine).** For the shareable trip plan link (TM05-172) I added the
`share_token` column to the `TripPlan` table. In Django a schema change is a class that
inherits from `django.db.migrations.Migration`:

```python
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("planning", "0006_trip_plan_planned_route"),
    ]

    operations = [
        migrations.AddField(
            model_name="tripplan",
            name="share_token",
            field=models.CharField(blank=True, max_length=64, null=True, unique=True),
        ),
    ]
```

My subclass defines no methods at all. Everything that applies the change to the database,
or reverses it, is inherited from Django's `Migration` base class. The subclass only
**overrides two class attributes** that the base class declares as empty lists:
`dependencies` (this change must run after migration 0006) and `operations` (add one
column). When Django migrates the database, the inherited methods read those attributes
from my subclass. This is inheritance used as intended: reuse all of the parent's
behaviour and specialise it with data. (The same override is discussed under
polymorphism in 2.4.6.)

**Example 3 — using the DOM's class hierarchy.** In 2.4.6, `describe()` and `titleOf()`
accept any DOM `Element` and work the same on an `HTMLButtonElement`, an
`HTMLAnchorElement` or an `SVGElement`. All of those inherit `getAttribute` and `matches`
from `Element`. `titleOf` checks `instanceof SVGElement` to handle the one subclass that
stores its tooltip differently.

**Design choice: inherit from the framework, compose the UI.** I used inheritance where a
framework provides a base class built to be extended (`Error`, Django's `Migration`), and
composition for the React UI. React's own documentation recommends composition over
`class X extends Component`, so the UI is built from small components and functions with
interfaces as the contracts between them: `TipNode` and `Box` (2.4.4), `Region`, and the
component props types play the part a base class would play in a class-based design.
Choosing between inheritance and composition for each part, rather than forcing one
everywhere, is the design decision this section demonstrates. I did not design a class
hierarchy of my own; the project's hierarchies are in the Django models and pipeline
adapters my teammates wrote.

---

## 2.4.6 Polymorphism

**Example 1 — `frontend/src/input/TouchTips.tsx` (102 of 102 lines mine).** One call site
handles every kind of element a finger can land on:

```tsx
const INTERACTIVE = "button, a[href], input, select, textarea, summary, label, [role='button']";
const OPEN_CLASS = "is-tip-open";

function titleOf(el: Element): string | null {
  const attr = el.getAttribute("title");
  if (attr) return attr;
  const svgTitle = el instanceof SVGElement ? el.querySelector(":scope > title") : null;
  return svgTitle?.textContent ?? null;
}

function chainFrom(start: Element | null): Element[] {
  const chain: Element[] = [];
  for (let el = start; el && el !== document.body; el = el.parentElement) chain.push(el);
  return chain;
}

function describe(el: Element): TipNode {
  return {
    title: titleOf(el),
    interactive: el.matches(INTERACTIVE),
    disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true",
  };
}
```

and, inside the component's touch handler:

```tsx
      const chain = chainFrom(document.elementFromPoint(event.clientX, event.clientY));
      const index = tipFor(chain.map(describe));
```

`chain` is typed `Element[]`, but at runtime it holds a mix of concrete types: a `<span>`
inside a `<button>` inside a `<div>`, or an SVG `<rect>` in the elevation chart inside an
`<svg>`. `chain.map(describe)` calls the same `getAttribute` and `matches` on each one, and
each concrete element type answers for itself. This is subtype polymorphism through the DOM's
`Element` hierarchy. The one real difference in behaviour, SVG keeping its tooltip in a
`<title>` child, is handled with `instanceof SVGElement`. Then all the different element
types become one `TipNode` type, which `tipFor` (2.4.4) handles the same way for all of them.

**Example 2 — `frontend/src/map/popups.ts`.** One function takes any clickable map layer and
sends it to the right renderer:

```ts
/** Popup HTML for a feature from `layer`. */
function popupFor(layer: ClickableLayer, properties: Properties): string {
  switch (layer) {
    case "campsites":
      return campsitePopup(properties);
    case "trails":
      return trailPopup(properties);
    case "water":
      return waterPopup(properties);
    case "peaks":
      return peakPopup(properties);
    case "trailheads":
      return trailheadPopup(properties);
  }
}
```

The map page has one click handler for every layer. It passes the layer name and the
feature's properties, and gets back popup HTML whatever kind of feature was clicked. This is
polymorphic dispatch on a TypeScript union type (`ClickableLayer`): one interface, five
behaviours, chosen at runtime by the kind of feature. It also has a safety guarantee a
class hierarchy would not give for free: the compiler checks every case is covered, so if
someone adds a new layer to the union and forgets its popup, the build fails. I wrote the
function and the campsite, trail and water cases. Davis Stapleton later renamed the
parameter type to `ClickableLayer`. Bleron Balidemaj added the `peaks` and
`trailheads` cases later (TM05-122). My three renderers, for example the water one, are:

```ts
function waterPopup(properties: Properties): string {
  const waterType = WATER_TYPES[properties?.feature_type as string];
  const perennial = properties?.perennial;
  const fallbackName = `Unnamed ${waterType?.noun ?? "water feature"}`;

  return popup("Water", (properties?.name as string) || fallbackName, [
    row("Type", waterType?.label ?? "Unknown", !waterType),
    row(
      "Flow",
      perennial === true ? "Year-round" : perennial === false ? "Intermittent" : "Unknown",
      perennial !== true && perennial !== false,
    ),
  ]);
}
```

**Example 3 — overriding: the migration from 2.4.5.** Django's `Migration` base class
declares `dependencies` and `operations` as empty lists, and its own inherited methods
loop over `self.operations` to change the database. My subclass in
`0007_trip_plan_share_token.py` (the whole 15-line file is shown in 2.4.5, Example 2)
**overrides** both attributes, with "run after migration 0006" and "add the
`share_token` column". Django's migration runner treats every
migration in the project as a `Migration` and calls the same inherited methods on each.
Which change actually happens depends on the overriding values in each subclass. For
mine, that is adding the `share_token` column. This is runtime polymorphism through
overriding. In Python the overridden member is a class attribute here rather than a
method, but the mechanism is the same: the base-class code looks the name up on the
object and gets the subclass's version.

**Example 4 — substitution: `ViewshedError` wherever an `Error` is expected.** Because
`ViewshedError` is a subclass of `Error` (2.4.5), it can stand in anywhere an `Error` is
expected: it rejects a `Promise`, it is caught by an ordinary `.catch()`, and Node's
`assert.rejects` accepts it in the tests (2.4.8(d)). Code written for the general type
works unchanged with the specific one, and only the one place that needs to know asks
`error instanceof ViewshedError`. That is the substitution principle behind subtype
polymorphism.

**Overloading in TypeScript and Python.** Neither language overloads the way Java does.
Python keeps only the last `def` with a given name, and TypeScript allows several
signatures but only one function body. The idiomatic way to give one function several
call forms in both languages is optional and default parameters, and that is what I
used:

- `LongPress.start(x, y, now, touches = 1)` (2.4.3) is called as
  `start(x, y, now, touches)` from the map's touch handler, which passes the real finger
  count, and as `start(100, 100, 0)` in the tests (2.4.8(d)), where one finger is assumed.
- `placeTip(anchor, tip, viewport, gap = 8, margin = 8)` (2.4.4) is called with three
  arguments by the tooltip component, and also accepts a custom gap and margin.

One implementation serves every call form, so the different forms can never drift
apart. That is the problem overloading solves in Java.

---

## 2.4.7 Coding standards

The team's standard is written in `docs/coding-conventions.md` and checked by CI on every
push: ruff on Python (100-character lines; pyflakes, pycodestyle, isort, pyupgrade and
bugbear rule sets), oxlint plus a type-checked Vite build on the frontend, and both test
suites. The examples below come from four different files of mine. Each shows one of the
standards being applied.

**(a) One source of truth, enforced by a test — `frontend/src/layout/breakpoints.ts`
(48 of 49 lines mine).**

```ts
/**
 * The app's one set of layout breakpoints (TM05-130). Pure, so node --test checks it.
 *
 *   phone    0 – 640 px     side panels become bottom sheets (components/Sheet.tsx)
 *   tablet   641 – 1279 px  tablets, and large phones in landscape: panels stay docked,
 *                           sized down, under the search row (tablet.css)
 *   desktop  1280 px and up the original layout, unchanged
 *
 * CSS cannot read a custom property inside `@media`, so stylesheets spell these queries
 * out, and tests/breakpoints.test.ts fails the build if any `@media` width in src/ is not
 * one of the MEDIA strings below, character for character. TypeScript imports MEDIA.
 */

export type Layout = "phone" | "tablet" | "desktop";

/** The widest viewport, in CSS px, that each layout covers. Desktop has no upper bound. */
export const BREAKPOINTS = {
  phoneMaxPx: 640,
  tabletMaxPx: 1279,
  /** The tallest viewport counted as short (a phone in landscape is 320-430px). */
  shortMaxPx: 500,
} as const;

/** The only width, height and pointer media queries the app uses, in CSS and matchMedia(). */
export const MEDIA = {
  phone: `(max-width: ${BREAKPOINTS.phoneMaxPx}px)`,
  tablet: `(min-width: ${BREAKPOINTS.phoneMaxPx + 1}px) and (max-width: ${BREAKPOINTS.tabletMaxPx}px)`,
  /** Phone or tablet: anything narrower than the desktop layout. */
  belowDesktop: `(max-width: ${BREAKPOINTS.tabletMaxPx}px)`,
  /** A short viewport: a phone on its side. Overlays that open tall start folded. */
  short: `(max-height: ${BREAKPOINTS.shortMaxPx}px)`,
  /** A touch screen, whatever its size (TM05-131): no hover, and a thumb for a pointer. */
  touch: "(pointer: coarse)",
} as const;

/**
 * Overlays that list a lot start folded where the map is small (matchMedia queries): the
 * layer list below desktop width. (Trail search results start folded on every screen.)
 */
export const FOLDED_AT_START = {
  layers: MEDIA.belowDesktop,
} as const;

/** The layout a viewport `widthPx` wide gets. */
export function layoutFor(widthPx: number): Layout {
  if (widthPx <= BREAKPOINTS.phoneMaxPx) return "phone";
  if (widthPx <= BREAKPOINTS.tabletMaxPx) return "tablet";
  return "desktop";
}
```

This shows the team's no-magic-numbers rule. Every breakpoint is defined once. Each name
carries its unit (`phoneMaxPx`, `widthPx`), as our convention requires (the backend's
equivalent is `distance_m`). `as const` and a string-literal union type mean a misspelled
layout name fails at compile time. Every export has a doc comment saying what it is for.

**(b) Units in names, and never stating something we do not know — `frontend/src/map/popups.ts`.**

```ts
const METRES_PER_MILE = 1609.344;
```

```ts
function campsitePopup(properties: Properties): string {
  const siteType = ((properties?.site_type as string) ?? "unknown").replace(/_/g, " ");
  const reservable = properties?.reservable;
  const capacity = properties?.capacity;

  return popup("Campsite", (properties?.name as string) || "Unnamed campsite", [
    row("Type", siteType, siteType === "unknown"),
    row(
      "Reservable",
      reservable === true ? "Yes" : reservable === false ? "No" : "Unknown",
      reservable !== true && reservable !== false,
    ),
    row(
      "Capacity",
      isMissing(capacity) ? "Unknown" : `${capacity} people`,
      isMissing(capacity),
      true,
    ),
  ]);
}
```

The conversion constant is a named `UPPER_SNAKE` constant spelled out in full. It is not a
bare `1609.344` in the middle of the arithmetic. This example also shows the project's rule
that a missing value is not a fact. The API sends `null` when the source did not say, so
`reservable` is checked against `true` and `false` explicitly. `null` is shown as "Unknown"
and styled differently, never quietly turned into "No".

**(c) Python conventions — `backend/planning/share_views.py` (59 of 59 lines mine).**

```python
"""
Shareable trip plan links (TM05-172). Contract: docs/api.md, "Sharing a plan".

    POST   /api/plans/<id>/share/   the owner turns sharing on; returns the token
    DELETE /api/plans/<id>/share/   the owner revokes the link
    GET    /api/shared/<token>/     anyone with the link: the plan, read-only, no sign-in

The token is long and random (secrets.token_urlsafe, 256 bits), so a link can't be
guessed. Revoking clears it: the old link is a 404 from then on, and sharing again makes a
new token. The shared view carries the route, the nights and the daily stats, and nothing
about the owner: no username, email or plan id, and none of the owner's waypoints.
"""

import secrets

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import TripPlan
from .plan_views import _public, _work_out
from .plans import PlanError

TOKEN_BYTES = 32


def share_payload(plan: TripPlan) -> dict:
    return {"token": plan.share_token, "path": f"/shared/{plan.share_token}"}


@api_view(["POST", "DELETE"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def plan_share_view(request, pk: int):
    plan = get_object_or_404(TripPlan, pk=pk, user=request.user)
    if request.method == "DELETE":
        plan.share_token = None
        plan.save(update_fields=["share_token"])
        return Response(status=status.HTTP_204_NO_CONTENT)
    if plan.share_token:
        return Response(share_payload(plan))
    plan.share_token = secrets.token_urlsafe(TOKEN_BYTES)
    plan.save(update_fields=["share_token"])
    return Response(share_payload(plan), status=status.HTTP_201_CREATED)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def shared_plan_view(request, token: str):
    plan = get_object_or_404(TripPlan, share_token=token)
    try:
        worked = _public(_work_out(plan))
    except PlanError as error:
        return Response({"error": str(error)}, status=status.HTTP_400_BAD_REQUEST)
    return Response({"name": plan.name, "trail_name": plan.trail_name, **worked})
```

This file follows the backend standard. The module docstring documents the HTTP contract
and links to `docs/api.md`. Imports are grouped standard library → third-party → local, as
ruff's isort rule requires. Parameters have type hints (`pk: int`, `token: str`). The magic
number is a named constant (`TOKEN_BYTES`). Status codes use DRF's named constants rather
than bare `201`/`204`. It also shows security by default: the owner lookup
`get_object_or_404(TripPlan, pk=pk, user=request.user)` returns a 404 rather than a 403 for
someone else's plan, so it does not even reveal that the plan exists.

**(d) React conventions — `frontend/src/pages/SharedPlan.tsx` (137 of 137 lines mine).**

```tsx
export default function SharedPlan() {
  const { token = "" } = useParams();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getSharedPlan(token)
      .then((answer) => live && setPlan(answer))
      .catch((error: Error) => live && setProblem(error.message));
    return () => {
      live = false;
    };
  }, [token]);

  return (
    <main className="page shared-plan-page">
      <article className="shared-plan" aria-label="Shared overnight plan">
        {problem && (
          <p className="plan-problem" role="alert">
            {problem}
          </p>
        )}
        {!plan && !problem && <p className="plan-hint">Loading the plan…</p>}
        {plan && <PlanBody plan={plan} />}
      </article>
    </main>
  );
}
```

This follows the frontend conventions. State is typed (`Plan | null`). Every effect cleans
up after itself, so a slow response cannot update a page that has already been left. All
three states are handled explicitly: loading, error and loaded. Errors are announced to
screen readers with `role="alert"`. There are no inline colours: all styling comes from
class names backed by the shared `theme.css` design tokens, which the team requires (no hex
values in components).

---

## 2.4.8 Unit testing

I wrote four test files, covering four different units: the touch module, the breakpoints
module, the `LongPress` class with its `ViewshedError` type, and the two share views on the
backend. The three frontend files run with Node's built-in test runner, and the backend
one runs with pytest against a PostGIS test database. All of them run in CI on every push.
On 2026-12-06 all 19 frontend tests below passed locally (`node --test
tests/touch.test.ts tests/breakpoints.test.ts tests/viewshedHere.test.ts`: 19 pass,
0 fail).

### (a) `frontend/tests/touch.test.ts` → tests `touch.ts` (code shown in 2.4.4)

68 of 68 lines mine. Seven tests cover all five exported functions of the touch module:
`isTouch`, `tapPreview`, `clearsOnLeave`, `tipFor` and `placeTip`.

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { clearsOnLeave, isTouch, placeTip, tapPreview, tipFor, type TipNode } from "../src/input/touch.ts";

test("only a finger counts as touch; a mouse and a pen keep the desktop behaviour", () => {
  assert.equal(isTouch("touch"), true);
  assert.equal(isTouch("mouse"), false);
  assert.equal(isTouch("pen"), false);
  assert.equal(isTouch(""), false);
});

test("a mouse click opens straight away, as it always did", () => {
  assert.deepEqual(tapPreview(null, "a", "mouse"), { pinned: null, open: true });
  assert.deepEqual(tapPreview("b", "a", "mouse"), { pinned: "b", open: true });
});

test("a first tap previews and pins; a second tap on the same row opens it", () => {
  const first = tapPreview(null, "a", "touch");
  assert.deepEqual(first, { pinned: "a", open: false });
  assert.deepEqual(tapPreview(first.pinned, "a", "touch"), { pinned: "a", open: true });
  // Tapping another row moves the preview there instead of opening anything.
  assert.deepEqual(tapPreview("a", "b", "touch"), { pinned: "b", open: false });
});

test("the profile cursor stays where a finger left it, and goes when a mouse leaves", () => {
  assert.equal(clearsOnLeave("mouse", false), true);
  assert.equal(clearsOnLeave("mouse", true), false); // still dragging
  assert.equal(clearsOnLeave("touch", false), false);
  assert.equal(clearsOnLeave("pen", false), true);
});

const plain = (title: string | null = null): TipNode => ({ title, interactive: false, disabled: false });
const control = (title: string | null = null, disabled = false): TipNode => ({ title, interactive: true, disabled });

test("a tap on something with a title shows that title", () => {
  assert.equal(tipFor([plain("Exposed ridge, mi 1.2 to 1.6")]), 0);
  // The span tapped has none; its parent stat does.
  assert.equal(tipFor([plain(), plain("Naismith's rule, plus 1 h per 600 m up")]), 1);
  assert.equal(tipFor([plain(), plain()]), -1);
  assert.equal(tipFor([plain("   ")]), -1);
});

test("a control's tap does what the control does; only a disabled one explains itself", () => {
  assert.equal(tipFor([control("Show your location")]), -1);
  // A title inside an enabled row button: the row opens, no tip.
  assert.equal(tipFor([plain("Campsite score, 0-100"), control()]), -1);
  assert.equal(tipFor([control("You can compare up to 3 trails. Remove one first.", true)]), 0);
});

test("the tip sits centred above what was tapped, inside the screen", () => {
  const viewport = { width: 390, height: 844 };
  const tip = { width: 200, height: 40 };
  assert.deepEqual(placeTip({ left: 145, top: 400, width: 100, height: 20 }, tip, viewport), {
    left: 95,
    top: 352,
    below: false,
  });
  // Near the left edge it is pushed in, not cut off.
  assert.equal(placeTip({ left: 0, top: 400, width: 20, height: 20 }, tip, viewport).left, 8);
  // Near the right edge too.
  assert.equal(placeTip({ left: 370, top: 400, width: 20, height: 20 }, tip, viewport).left, 182);
  // No room above: it goes below.
  assert.deepEqual(placeTip({ left: 145, top: 20, width: 100, height: 20 }, tip, viewport), {
    left: 95,
    top: 48,
    below: true,
  });
});
```

These tests show why the abstraction in 2.4.4 was worth it. The `plain()` and `control()`
builders produce `TipNode` values directly, so the tooltip rules are tested with no browser
and no DOM. The edge cases are the ones that would break on a real phone: whitespace-only
titles, a title nested inside an enabled button, a disabled button that must explain itself,
and a tooltip that would go off the left edge, off the right edge, or above the top of a
390-pixel-wide iPhone screen.

### (b) `frontend/tests/breakpoints.test.ts` → tests `breakpoints.ts` (code shown in 2.4.7a)

66 of 69 lines mine (lines 38–39 and 41, the folded-layer-list test body, were updated by
Davis Stapleton).

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BREAKPOINTS, FOLDED_AT_START, MEDIA, layoutFor } from "../src/layout/breakpoints.ts";

const SRC = join(import.meta.dirname, "..", "src");

function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

test("the widths the AC names get the layouts they should", () => {
  assert.equal(layoutFor(320), "phone");
  assert.equal(layoutFor(390), "phone");
  assert.equal(layoutFor(640), "phone");
  assert.equal(layoutFor(641), "tablet");
  assert.equal(layoutFor(768), "tablet"); // iPad portrait
  assert.equal(layoutFor(844), "tablet"); // iPhone 14 in landscape
  assert.equal(layoutFor(932), "tablet"); // iPhone Pro Max in landscape
  assert.equal(layoutFor(1024), "tablet"); // iPad landscape
  assert.equal(layoutFor(1279), "tablet");
  assert.equal(layoutFor(1280), "desktop");
  assert.equal(layoutFor(1440), "desktop");
});

test("the media queries agree with the numbers they are built from", () => {
  assert.equal(MEDIA.phone, "(max-width: 640px)");
  assert.equal(MEDIA.tablet, "(min-width: 641px) and (max-width: 1279px)");
  assert.equal(MEDIA.belowDesktop, "(max-width: 1279px)");
  assert.equal(MEDIA.short, "(max-height: 500px)");
  assert.equal(MEDIA.touch, "(pointer: coarse)");
  assert.ok(BREAKPOINTS.phoneMaxPx < BREAKPOINTS.tabletMaxPx);
});

test("the layer list starts folded on small screens, never on a desktop", () => {
  // Phone and tablet. Trail search results start folded on every screen (map redesign).
  assert.equal(FOLDED_AT_START.layers, MEDIA.belowDesktop);
  assert.deepEqual(Object.keys(FOLDED_AT_START), ["layers"]);
});

test("every @media width, height or pointer query in a stylesheet is a shared one", () => {
  const allowed = new Set<string>(Object.values(MEDIA));
  const strays: string[] = [];
  for (const file of filesUnder(SRC, /\.css$/)) {
    const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of css.matchAll(/@media\s+([^{]+)\{/g)) {
      const query = match[1].trim().replace(/\s+/g, " ");
      if (!/\b(width|height|pointer|hover)\b/.test(query)) continue; // reduced motion
      if (!allowed.has(query)) strays.push(`${file.slice(SRC.length + 1)}: @media ${query}`);
    }
  }
  assert.deepEqual(strays, [], "use a query from src/layout/breakpoints.ts MEDIA");
});

test("no component spells out its own width, height or pointer query", () => {
  const strays: string[] = [];
  for (const file of filesUnder(SRC, /\.tsx?$/)) {
    if (file.endsWith(join("layout", "breakpoints.ts"))) continue;
    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(/matchMedia\(\s*["'`]([^"'`]*(?:width|height|pointer|hover)[^"'`]*)["'`]/g)) {
      strays.push(`${file.slice(SRC.length + 1)}: ${match[1]}`);
    }
    if (/\binnerWidth\b/.test(code)) strays.push(`${file.slice(SRC.length + 1)}: innerWidth`);
  }
  assert.deepEqual(strays, [], "import MEDIA from src/layout/breakpoints.ts");
});
```

The first test checks the boundaries exactly: 640/641 and 1279/1280, plus the real device
widths named in the story's acceptance criteria. The last two tests go beyond the unit
itself and enforce the coding standard from 2.4.7(a) across the whole frontend. They read
every stylesheet and component and fail the build if anyone hard-codes a media query
instead of using `MEDIA`. So the single-source-of-truth rule is checked automatically, not
just agreed on.

### (c) `tests/test_plan_share.py` → tests `share_views.py` (code shown in 2.4.7c)

135 of 135 lines mine. These are pytest integration tests through Django REST Framework's
`APIClient`, against a real PostGIS test database. They test `plan_share_view` and
`shared_plan_view`, and the share token stored on the `TripPlan` model. Fixtures `route`,
`site`, `save` and `client_for` are shared helpers imported from `test_plans.py`, which
Davis Stapleton wrote. Everything in the file below is mine.

```python
"""
Shareable trip plan links (TM05-172): the owner creates a read-only link with a long random
token, anyone can open it without signing in, it never shows the owner's account, and once
revoked it stops working.

Uses the straight 4 km test route and tent-shaped profile from test_plans.py.
"""

import json

import pytest
from rest_framework.test import APIClient
from test_plans import client_for, network, route, save, site  # noqa: F401 (fixtures)

from planning.models import TripPlan


@pytest.fixture
def alice():
    return client_for("alice")


@pytest.fixture
def bob():
    return client_for("bob")


@pytest.fixture
def plan_id(route, alice):  # noqa: F811
    site("node/near", 1000, name="Lower Camp")
    site("node/far", 3000, name="Upper Camp")
    response = save(alice, ["node/far", "node/near"], name="Two nights")
    assert response.status_code == 201
    return response.json()["id"]


def share(client, plan_id):
    return client.post(f"/api/plans/{plan_id}/share/")


@pytest.mark.django_db
@pytest.mark.integration
def test_the_owner_creates_a_long_random_link_once(plan_id, alice):
    first = share(alice, plan_id)

    assert first.status_code == 201
    token = first.json()["token"]
    assert len(token) >= 40  # 32 random bytes, URL-safe base64
    assert first.json()["path"] == f"/shared/{token}"
    # Sharing again keeps the same link; the owner's own view of the plan shows it.
    again = share(alice, plan_id)
    assert again.status_code == 200 and again.json()["token"] == token
    assert alice.get(f"/api/plans/{plan_id}/").json()["share_token"] == token


@pytest.mark.django_db
@pytest.mark.integration
def test_each_plan_gets_its_own_token(plan_id, alice):
    other = save(alice, ["node/near"]).json()["id"]
    assert share(alice, plan_id).json()["token"] != share(alice, other).json()["token"]


@pytest.mark.django_db
@pytest.mark.integration
def test_anyone_can_open_the_link_without_signing_in(plan_id, alice):
    token = share(alice, plan_id).json()["token"]

    response = APIClient().get(f"/api/shared/{token}/")

    assert response.status_code == 200
    plan = response.json()
    assert plan["name"] == "Two nights"
    assert plan["trail"]["name"] == "Test Trail"
    assert plan["nights"] == 2
    assert [s["display_name"] for s in plan["stops"]] == ["Lower Camp", "Upper Camp"]
    assert [d["distance_m"] for d in plan["days"]] == pytest.approx([1000, 2000, 1000], abs=0.5)
    assert plan["days"][0]["gain_m"] == pytest.approx(100, abs=5)
    assert plan["totals"]["distance_m"] == pytest.approx(4000, abs=0.5)


@pytest.mark.django_db
@pytest.mark.integration
def test_the_shared_plan_never_shows_the_owner(plan_id, alice):
    token = share(alice, plan_id).json()["token"]
    owner = TripPlan.objects.get(pk=plan_id).user
    owner.email = "alice@example.com"
    owner.save()

    body = APIClient().get(f"/api/shared/{token}/").json()

    text = json.dumps(body)
    assert "alice" not in text
    for key in ("id", "user", "username", "email", "share_token", "created_at", "updated_at"):
        assert key not in body


@pytest.mark.django_db
@pytest.mark.integration
def test_revoking_ends_access_and_sharing_again_makes_a_new_link(plan_id, alice):
    token = share(alice, plan_id).json()["token"]

    assert alice.delete(f"/api/plans/{plan_id}/share/").status_code == 204

    assert APIClient().get(f"/api/shared/{token}/").status_code == 404
    assert alice.get(f"/api/shared/{token}/").status_code == 404  # not even for the owner
    assert alice.get(f"/api/plans/{plan_id}/").json()["share_token"] is None
    fresh = share(alice, plan_id).json()["token"]
    assert fresh != token
    assert APIClient().get(f"/api/shared/{fresh}/").status_code == 200
    assert APIClient().get(f"/api/shared/{token}/").status_code == 404


@pytest.mark.django_db
@pytest.mark.integration
def test_only_the_owner_can_share_or_revoke(plan_id, alice, bob):
    token = share(alice, plan_id).json()["token"]

    assert share(bob, plan_id).status_code == 404
    assert bob.delete(f"/api/plans/{plan_id}/share/").status_code == 404
    assert APIClient().post(f"/api/plans/{plan_id}/share/").status_code == 401
    assert APIClient().get(f"/api/shared/{token}/").status_code == 200  # still shared


@pytest.mark.django_db
@pytest.mark.integration
def test_an_unknown_token_is_404(plan_id):
    assert APIClient().get("/api/shared/not-a-real-token/").status_code == 404


@pytest.mark.django_db
@pytest.mark.integration
def test_deleting_the_plan_ends_the_link(plan_id, alice):
    token = share(alice, plan_id).json()["token"]
    assert alice.delete(f"/api/plans/{plan_id}/").status_code == 204
    assert APIClient().get(f"/api/shared/{token}/").status_code == 404
```

Each test is named after the rule it checks, so the list of test names reads as the
feature's specification. Together the eight tests cover seven distinct responses across
both views: creating a token (201), sharing again and getting the same token (200),
revoking (204), anonymous access (200), an unknown or revoked token (404), a non-owner
(404), and no sign-in (401). The privacy test is the most important one. It serialises the
whole public response and checks that the owner's username and email appear nowhere in it, and that none of the
private fields (`id`, `user`, `share_token`, timestamps) are present. A test that only
checked "the email field is gone" would miss a leak somewhere else in the response.

### (d) `frontend/tests/viewshedHere.test.ts` → tests the `LongPress` class and `ViewshedError` (code shown in 2.4.3 and 2.4.5)

104 of 104 lines mine. Seven tests cover the viewshed module: the request URL, the
successful response, the error messages and the `ViewshedError` subclass, a network
failure, and the `LongPress` class.

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  errorMessage,
  fetchPointViewshed,
  LONG_PRESS_MOVE_PX,
  LONG_PRESS_MS,
  LongPress,
  MENU_LABEL,
  placeLabel,
  viewshedUrl,
  ViewshedError,
} from "../src/viewshed/here.ts";

const FEATURE = {
  type: "Feature",
  geometry: { type: "MultiPolygon", coordinates: [] },
  properties: {
    observer: { lat: 44.15025, lon: -73.95025 },
    region: "adirondacks",
    radius_m: 10000,
    eye_height_m: 1.7,
    resolution_m: 30,
    area_km2: 7.1,
    direction: "east",
    summary: "About 7.1 km² visible within 10 km, mostly to the east.",
    label: "Bare-earth elevation",
    note: "Terrain-model estimate from bare-earth elevation. Trees, buildings and recent changes aren't counted.",
    cached: false,
    computed_at: "2026-11-02T23:00:00Z",
  },
};

function respond(status: number, body: unknown) {
  return async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("the menu offers the one question", () => {
  assert.equal(MENU_LABEL, "What can I see from here?");
});

test("the request names the point", () => {
  assert.equal(viewshedUrl("http://api", 44.1502, -73.9502), "http://api/api/viewshed/?lat=44.150200&lon=-73.950200");
  assert.equal(placeLabel(44.1502, -73.9502), "44.15020, -73.95020");
});

test("a viewshed arrives labelled bare-earth elevation, with the caveat", async (t) => {
  t.mock.method(globalThis, "fetch", respond(200, FEATURE));
  const feature = await fetchPointViewshed("http://api", 44.15, -73.95);
  assert.equal(feature.properties.label, "Bare-earth elevation");
  assert.match(feature.properties.note, /Trees, buildings/);
  assert.match(feature.properties.summary, /km² visible/);
});

test("errors say what went wrong, using the server's reason", async (t) => {
  t.mock.method(globalThis, "fetch", respond(503, { error: "The terrain model hasn't been built for adirondacks yet." }));
  await assert.rejects(fetchPointViewshed("http://api", 44.15, -73.95), (error: unknown) => {
    assert.ok(error instanceof ViewshedError);
    assert.match(error.message, /^Can't work out the view here right now\. The terrain model/);
    return true;
  });
  assert.equal(
    errorMessage(422, { error: "That point is outside the areas CampSite covers." }),
    "That point is outside the areas CampSite covers.",
  );
  assert.match(errorMessage(500, null), /HTTP 500/);
  assert.match(errorMessage(503, "oops"), /terrain model isn't available/);
});

test("a network failure is a friendly error", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(fetchPointViewshed("http://api", 44.15, -73.95), /Couldn't reach the server/);
});

test("a long press fires once, after the hold time", () => {
  const press = new LongPress();
  press.start(100, 100, 0);
  assert.equal(press.due(LONG_PRESS_MS - 1), false);
  assert.equal(press.due(LONG_PRESS_MS), true);
  assert.equal(press.due(LONG_PRESS_MS + 100), false);
});

test("drifting, a second finger or lifting early cancels it", () => {
  const drift = new LongPress();
  drift.start(100, 100, 0);
  drift.move(100 + LONG_PRESS_MOVE_PX + 1, 100);
  assert.equal(drift.due(LONG_PRESS_MS), false);

  const wobble = new LongPress();
  wobble.start(100, 100, 0);
  wobble.move(100 + LONG_PRESS_MOVE_PX - 2, 100);
  assert.equal(wobble.due(LONG_PRESS_MS), true);

  const pinch = new LongPress();
  pinch.start(100, 100, 0, 2);
  assert.equal(pinch.due(LONG_PRESS_MS), false);

  const lifted = new LongPress();
  lifted.start(100, 100, 0);
  lifted.cancel();
  assert.equal(lifted.due(LONG_PRESS_MS), false);
});
```

These tests show two things the other files do not.

- **Testing a class through its public methods only.** The `LongPress` tests never touch
  the private `origin` or `startedAt` fields (2.4.3); they could not, because the compiler
  forbids it. Each test drives an object through `start`, `move`, `cancel` and `due`, and
  checks only what `due()` answers. The boundaries are exact: one millisecond short of
  the hold time is `false`, the hold time itself is `true`, and asking again afterwards is
  `false`, which proves a press fires only once. The second test builds four separate
  objects so that each cancel rule is checked on its own: drifting one pixel past the
  limit cancels, drifting two pixels inside it does not, a two-finger start never fires,
  and lifting early cancels.
- **Testing the inheritance from 2.4.5, without a network.** `t.mock.method` replaces
  the browser's `fetch` for the length of one test, so the server's answers (a success,
  a 503 with a reason, a network failure) are faked in memory. The error test checks
  `error instanceof ViewshedError`, which is the exact check the map component relies on,
  and then checks that the message is the friendly sentence built from the server's
  reason. The network test checks that a raw `TypeError: Failed to fetch` is never shown
  to the user.
