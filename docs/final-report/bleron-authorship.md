# Code you actually wrote — Bleron Balidemaj

Measured with `git blame` across the whole history on 2026-12-05, at commit `1dfbc03`.
"Yours" means lines currently in the file whose last author is you.

Use this to pick evidence for your individual report section. **Only use files where
your share is high** — a grader can check, and claiming code someone else wrote is
worse than having a thin section.

## Files with real authorship from you

| File | Your lines | Total | Your share |
|---|---|---|---|
| `tests/test_routing_elevation_source.py` | 318 | 318 | 100% |
| `tests/test_devdata.py` | 316 | 316 | 100% |
| `backend/routing/compare.py` | 194 | 194 | 100% |
| `backend/devdata/sample.py` | 148 | 148 | 100% |
| `backend/routing/elevation_source.py` | 146 | 146 | 100% |
| `frontend/src/map/landmarkLayers.ts` | 125 | 153 | 81% |
| `frontend/tests/landmarks.test.ts` | 106 | 106 | 100% |
| `backend/devdata/management/commands/build_sample.py` | 91 | 91 | 100% |
| `frontend/src/map/landmarks.ts` | 82 | 91 | 90% |
| `frontend/tests/screenHeight.test.ts` | 59 | 59 | 100% |
| `tests/test_legality_rules.py` | 53 | 377 | 14% |
| `backend/config/settings.py` | 47 | 226 | 20% |
| `backend/routing/management/commands/compare_graph_elevation.py` | 42 | 42 | 100% |
| `frontend/tests/regions.test.ts` | 35 | 35 | 100% |
| `frontend/src/modes/modes.ts` | 28 | 113 | 24% |

## Where your strongest evidence is, item by item

### Encapsulation

**STRONG**

`MosaicSampler` in `backend/routing/elevation_source.py` (146 lines, all yours). It holds `_src` and `_path` as internal state, exposes `sample()` as the only public way in, and keeps `_open()` private so callers cannot touch the raster handle directly.

### Abstraction

**STRONG**

`MosaicSampler.__call__` lets the object be used anywhere a plain function is expected. Callers ask for elevations and never learn whether the answer came from a local mosaic or the remote fallback.

### Inheritance

**WEAK**

No subclass in the code you own. Look at `Choice` and `EdgeRow` first; if neither is a subclass, write the honest paragraph saying your work was composition-based and explain why that suited a sampler with one implementation.

### Polymorphism

**MODERATE**

`MosaicSampler.__init__` takes `fallback: Callable = fetch_elevations`. Any callable with the same shape can be substituted, which is what the tests do. Show the injection and the test that swaps it.

### Coding standards

**STRONG**

Type hints throughout `elevation_source.py` and `compare.py`, plus `backend/devdata/sample.py`. Pull three short excerpts from different files.

### Unit testing

**STRONG**

`tests/test_routing_elevation_source.py` (318 lines) and `tests/test_devdata.py` (316 lines) are entirely yours. Paste a test beside the class it exercises.

---

Every claim above comes from the repo at `1dfbc03`. Open the file, read it, and only
use it if you recognise it as your work. If something here looks wrong, trust yourself
over this document.
