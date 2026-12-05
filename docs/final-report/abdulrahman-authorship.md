# Code you actually wrote — Abdulrahman Shaalan

Measured with `git blame` across the whole history on 2026-12-05, at commit `1dfbc03`.
"Yours" means lines currently in the file whose last author is you.

Use this to pick evidence for your individual report section. **Only use files where
your share is high** — a grader can check, and claiming code someone else wrote is
worse than having a thin section.

## Files with real authorship from you

| File | Your lines | Total | Your share |
|---|---|---|---|
| `tests/test_terrain.py` | 315 | 1149 | 27% |
| `tests/test_accounts_saved_campsites.py` | 264 | 317 | 83% |
| `tests/test_accounts_auth.py` | 249 | 249 | 100% |
| `tests/test_api_campsite_layer_scores.py` | 237 | 240 | 98% |
| `backend/routing/access.py` | 220 | 220 | 100% |
| `backend/accounts/views.py` | 190 | 208 | 91% |
| `tests/test_routing_access.py` | 176 | 176 | 100% |
| `backend/terrain/mappers.py` | 147 | 311 | 47% |
| `frontend/src/terrain/terrain.ts` | 100 | 245 | 40% |
| `backend/api/campsite_detail.py` | 92 | 197 | 46% |
| `backend/accounts/serializers.py` | 84 | 84 | 100% |
| `frontend/tests/terrain.test.ts` | 80 | 207 | 38% |
| `backend/config/settings.py` | 51 | 226 | 22% |
| `tests/test_api_tiles.py` | 50 | 494 | 10% |
| `backend/accounts/models.py` | 50 | 50 | 100% |

## Where your strongest evidence is, item by item

### Encapsulation

**STRONG**

`backend/accounts/models.py` — `SavedCampsite` and `ScoringWeights` keep their fields behind the model API, with a nested `Meta` controlling constraints.

### Abstraction

**STRONG**

`backend/routing/access.py` — `classify()` turns raw graph reach into an `Access` value. Callers get difficulty and a reason; the Naismith maths stays inside.

### Inheritance

**STRONG**

Your best item. `RegisterSerializer(serializers.Serializer)` and `SavedCampsiteSerializer(serializers.Serializer)` in `backend/accounts/serializers.py`, plus `SavedCampsite(models.Model)` and `ScoringWeights(models.Model)`. Real subclassing, with a base class you did not write doing the heavy lifting.

### Polymorphism

**STRONG**

Both models override `__str__`, and `SavedCampsiteSerializer` overrides `to_representation`. Django calls the base method name and your override runs. That is the textbook case.

### Coding standards

**STRONG**

`backend/accounts/views.py` (190 of 208 lines yours), `serializers.py`, `backend/routing/access.py`. Three files, three excerpts.

### Unit testing

**STRONG**

`tests/test_accounts_auth.py` (249 lines, all yours) and `tests/test_routing_access.py` (176 lines, all yours).

---

Every claim above comes from the repo at `1dfbc03`. Open the file, read it, and only
use it if you recognise it as your work. If something here looks wrong, trust yourself
over this document.
