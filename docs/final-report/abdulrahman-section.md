# 2.3 Abdulrahman Shaalan

My area of CampSite was the Django backend: user accounts (registration, login, logout,
account deletion), saved campsites, per-user scoring weights, and in the final sprints the
campsite access-difficulty classifier (how hard a site is to reach from the nearest
trailhead). Every code sample below is pasted from the project repository as it stands on
`main`, and every one is code I wrote: `git blame` attributes each quoted line to me.

## 2.3.1 Story metrics

From the TM05 Jira project as of 2026-12-06. These counts are stories assigned to me. They
do not include the 12 Sprint Report subtasks (SCRUM 1, SCRUM 2, Sprint Review,
Retrospective) I completed as Scrum Master in Sprints 3, 7 and 10.

| Metric | Value |
|---|---|
| Total stories completed | 22 |
| Total stories rolled over | 0 |
| Average completed per sprint | 1.83 (22 over 12 sprints) |
| Average rolled per sprint | 0.00 |

| Sprint | Stories completed | Rolled over |
|---|---|---|
| 1 | 1 (TM05-10 Basic backend that responds online) | 0 |
| 2 | 1 (TM05-16 User accounts and saved campsites) | 0 |
| 3 | 3 (TM05-32 Read saved campsites, sign out, and current user; TM05-33 Make all data browsable in Django admin; TM05-36 Sprint 3 Report) | 0 |
| 4 | 2 (TM05-45 Serve scored campsites through the API; TM05-70 Let users delete their account) | 0 |
| 5 | 4 (TM05-46 Let users weight the factors themselves; TM05-86 Add scores to the map's campsite layer; TM05-87 Richer saved campsites list; TM05-88 Rate-limit authentication endpoints) | 0 |
| 6 | 2 (TM05-114 Midterm presentation: metrics slide; TM05-115 Factor-weight sliders in the Profile) | 0 |
| 7 | 2 (TM05-120 Weather and alerts panel; TM05-123 Sprint 7 Report) | 0 |
| 8 | 2 (TM05-147 Terrain tool: cold-air pooling; TM05-148 Terrain tool: wind exposure) | 0 |
| 9 | 2 (TM05-133 Forms and the on-screen keyboard; TM05-162 Terrain tool: estimated sun hours) | 0 |
| 10 | 2 (TM05-171 Campsite access difficulty from the nearest trailhead; TM05-174 Sprint 10 Report) | 0 |
| 11 | 0 (no Sprint 11 was opened on the Jira board for 18 Nov – 2 Dec) | 0 |
| 12 | 1 (TM05-189 Write the individual report section) | 0 |

## 2.3.2 Hours logged

Hours logged in Jira per sprint, as of 2026-12-07.

| Sprint | Commits | Hours logged |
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
| 12 | 1 | 5.50 |
| **Total** | **54** | **55.50** |

**Average hours per sprint:** 4.63 (55.50 hours over 12 sprints)

---

## 2.3.3 Encapsulation

**Example 1: `NodeIndex`, a spatial lookup that hides its own storage** (`backend/routing/access.py`)

```python
class NodeIndex:
    """Nearest graph node to a point, in the graph's metre coordinates: a grid of
    `cell_m` squares, so a lookup only checks the nine cells round the point."""

    def __init__(self, coords: dict[int, tuple[float, float]], cell_m: float):
        self.cell_m = cell_m
        self.cells: dict[tuple[int, int], list[tuple[int, float, float]]] = {}
        for node, (x, y) in coords.items():
            self.cells.setdefault(self._cell(x, y), []).append((node, x, y))

    def _cell(self, x: float, y: float) -> tuple[int, int]:
        return math.floor(x / self.cell_m), math.floor(y / self.cell_m)

    def nearest(self, x: float, y: float, max_m: float) -> tuple[int, float] | None:
        """(node, distance_m) of the nearest node within `max_m`, which must not exceed
        the cell size; ties break on the lower node id. None when there is none."""
        cx, cy = self._cell(x, y)
        best: tuple[float, int] | None = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for node, nx, ny in self.cells.get((cx + dx, cy + dy), ()):
                    distance = math.hypot(nx - x, ny - y)
                    if distance <= max_m and (best is None or (distance, node) < best):
                        best = (distance, node)
        return None if best is None else (best[1], best[0])
```

*What it demonstrates.* Callers get one public operation, `nearest(x, y, max_m)`. They
never see the grid of cells, how points are bucketed, or the rule that only nine
neighbouring cells are searched. The bucketing helper `_cell` has a leading underscore,
Python's convention for a private member, and only the class's own methods call it. The
constructor builds the grid once, so its layout can't drift out of step with the lookup.
That layout could change, for example to a k-d tree, without changing a single caller.

**Example 2: immutable value objects with a derived property** (`backend/routing/access.py`)

```python
@dataclass(frozen=True)
class Reach:
    """The quickest walk to a node from any trailhead, as walked."""

    trailhead: str
    length_m: float
    ascent_m: float
    cost: float  # the search's cost: Naismith seconds times each edge's factor

    @property
    def naismith_s(self) -> float:
        return naismith_seconds(self.length_m, self.ascent_m)


@dataclass(frozen=True)
class Access:
    access_class: str
    reason: str
    trailhead: str = ""
    distance_m: float | None = None
    gain_m: float | None = None
    time_s: float | None = None
```

*What it demonstrates.* `frozen=True` means that once a `Reach` or `Access` exists, no code
can reassign its fields, so a computed result can't be corrupted after the fact. The
walking time `naismith_s` is a read-only property computed from the object's own state,
not a separately stored field. It therefore can never disagree with the distance and
climb it comes from.

**Example 3: a model whose invariants are enforced inside the class** (`backend/accounts/models.py`)

```python
class SavedCampsite(models.Model):
    """A user bookmarking a campsite. Foundation for trip planning later."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="saved_campsites",
    )
    campsite = models.ForeignKey(
        Campsite,
        on_delete=models.CASCADE,
        related_name="saved_by",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "campsite"], name="unique_saved_campsite")
        ]
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user} saved {self.campsite}"
```

*What it demonstrates.* The class itself enforces the rule "a user saves a given campsite
at most once" through the nested `Meta` unique constraint, which becomes a database
constraint. It does not rely on every caller remembering to check. The model sets
`created_at` itself (`auto_now_add`), so outside code cannot supply a timestamp. Deleting a
user or campsite cleans up its bookmarks (`CASCADE`), so no orphan rows are left behind.

---

## 2.3.4 Abstraction

I did not write an abstract base class or a formal interface (`abc.ABC`) in this project.
The project's one abstract hierarchy, the data-pipeline source adapters (`fetch`,
`normalize`, `load`), belongs to Davis Stapleton's area, and I don't claim it. What I did
write is abstraction by function and by layer: a small public surface that hides a
non-trivial computation.

**Example: `site_access()` and `classify()`** (`backend/routing/access.py`)

```python
def classify(
    distance_m: float, gain_m: float, time_s: float, trailhead: str, settings: dict
) -> Access:
    """Easy, moderate or hard: the first class in `settings['classes']` whose every limit
    the walk is within, else hard. The reason gives the walk and the limit it passed."""
    walk = (
        f"{distance_m / 1000:.1f} km and {round(gain_m)} m of climb "
        f"from {trailhead or 'a trailhead'}, "
        f"about {_duration(time_s)} by Naismith's rule"
    )
    classes = settings["classes"]
    for name in (EASY, MODERATE):
        limits = classes[name]
        if (
            distance_m <= limits["distance_km"] * 1000
            and gain_m <= limits["gain_m"]
            and time_s <= limits["time_h"] * 3600
        ):
            return Access(
                name,
                f"{walk}: within {_limits_text(limits)}.",
                trailhead,
                distance_m,
                gain_m,
                time_s,
            )
    return Access(
        HARD,
        f"{walk}: over the moderate limit of {_limits_text(classes[MODERATE])}.",
        trailhead,
        distance_m,
        gain_m,
        time_s,
    )


def unknown(reason: str) -> Access:
    return Access(UNKNOWN, reason)


def site_access(reach: Reach | None, approach_m: float | None, settings: dict) -> Access:
    """A campsite's access from the Reach of its nearest point on the graph and the
    straight line from that point to the site (`approach_m`, walked flat). No point
    within `campsite_max_m` (approach None) or no trailhead reaching it is unknown."""
    if approach_m is None:
        return unknown(
            f"No trail within {settings['campsite_max_m']:g} m of this site, so how far it is "
            "from a trailhead is not known."
        )
    if reach is None:
        return unknown(
            "No trailhead connects to the trails near this site, so its access is not known."
        )
    distance = reach.length_m + approach_m
    time_s = naismith_seconds(distance, reach.ascent_m)
    return classify(distance, reach.ascent_m, time_s, reach.trailhead, settings)
```

*What it demonstrates.* The caller (the database layer that stores each campsite's
result) asks one question: "how hard is this site to reach?" It gets back an `Access`
value with a class and a one-line reason. Hidden behind that call are:
- adding the off-trail approach to the trail distance
- Naismith's walking-time rule
- the thresholds, read from configuration rather than hard-coded
- the formatting of the human-readable reason
- the two different "unknown" cases

The module also contains no Django or database code at all: the SQL side sits behind
another module. So the classification logic is abstracted away from storage, and the
tests below exercise it without a database.

---

## 2.3.5 Inheritance

**Example: `RegisterSerializer` extends Django REST Framework's `Serializer`** (`backend/accounts/serializers.py`)

```python
class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("That username is already taken.")
        return value

    def validate(self, attrs):
        # Run against an unsaved User so UserAttributeSimilarityValidator can compare
        # the password to the username/email being registered, not just check it alone.
        candidate = User(username=attrs["username"], email=attrs["email"])
        validate_password(attrs["password"], user=candidate)
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
        )
```

*What it demonstrates.* `RegisterSerializer` **inherits** from the framework's base class
everything it doesn't define: input parsing, the `is_valid()` pipeline, error collection
and formatting, the `validated_data` dictionary, and `save()`. It **overrides** three hook
methods the parent defines for subclasses to fill in:
- `validate_username`, a per-field check that rejects a taken username case-insensitively
- `validate`, a cross-field check that runs Django's password validators against the new
  user, so a password too similar to the username is refused
- `create`, which calls `create_user` so the password is stored hashed and never in plain
  text

The subclass is about twenty lines because the parent does most of the work.

The two models in the Encapsulation section, `SavedCampsite(models.Model)` and
`ScoringWeights(models.Model)`, are also subclasses. They inherit Django's whole ORM
(`save()`, `delete()`, `objects` queries, migrations) and declare only their fields and
constraints.

---

## 2.3.6 Polymorphism

**Example 1: `to_representation` overrides the parent and extends it with `super()`** (`backend/accounts/serializers.py`)

```python
class SavedCampsiteSerializer(serializers.Serializer):
    id = serializers.CharField(source="campsite.source_id", read_only=True)
    name = serializers.CharField(source="campsite.name", read_only=True)
    site_type = serializers.CharField(source="campsite.site_type", read_only=True)
    reservable = serializers.BooleanField(source="campsite.reservable", read_only=True)
    capacity = serializers.IntegerField(source="campsite.capacity", read_only=True)
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    saved_at = serializers.DateTimeField(source="created_at", read_only=True)

    def to_representation(self, saved):
        site = saved.campsite
        facts = facts_of(site)
        return {
            **super().to_representation(saved),
            **display_name_payload(site, facts),
            **score_payload(site, self.context.get("scoring")),
            "public_land": public_land_payload(facts),
        }

    def get_latitude(self, saved) -> float:
        return saved.campsite.geom.y

    def get_longitude(self, saved) -> float:
        return saved.campsite.geom.x
```

(The class docstring, 24 lines explaining the design, is omitted here for length; it is
quoted in full under Coding Standards.)

*What it demonstrates.* DRF's own code calls `serializer.data`, which calls
`self.to_representation(instance)`. It doesn't know or care which serializer class it is
holding. For `SavedCampsiteSerializer`, dynamic dispatch runs **my** override. The
override first calls `super().to_representation(saved)`, so the parent still turns the
declared fields into a dictionary. It then adds the campsite's display name, its
personalised score and its public-land unit. One call site, `serializer.data`, gives
different behaviour depending on the concrete class. The `get_latitude` / `get_longitude`
methods are a second form of the same idea: `SerializerMethodField` looks up and calls
`get_<field_name>` by name at runtime.

**Example 2: one call site, `str(obj)`, answered by different classes** (`backend/accounts/models.py`)

```python
class SavedCampsite(models.Model):
    ...
    def __str__(self):
        return f"{self.user} saved {self.campsite}"


class ScoringWeights(models.Model):
    """A user's own factor weights (TM05-46), keyed by factor as in scoring/config.yml.

    Only the weights: curves and caps stay the shipped config's, so a user can change what
    matters to them but not what a factor measures. Factors missing here use the default
    weight, which also covers a factor added after the user saved.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name="scoring_weights",
    )
    weights = models.JSONField()
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"scoring weights for {self.user}"
```

*What it demonstrates.* Both classes override `__str__` from `models.Model`. The Django
admin, the shell and log messages all call `str(obj)` on whatever model instance they
hold. A `SavedCampsite` answers "rania saved Marcy Dam" and a `ScoringWeights` answers
"scoring weights for rania", while the calling code is identical. (The `...` stands for the
fields shown in full under Encapsulation.)

**Example 3: `serializer.save()` dispatching to my `create()`** (`backend/accounts/views.py`)

```python
@throttle_scope(REGISTER)
@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    username = serializer.validated_data["username"]
    email = serializer.validated_data["email"]

    if not User.objects.filter(email__iexact=email).exists():
        serializer.save()

    return Response({"username": username, "email": email}, status=status.HTTP_201_CREATED)
```

*What it demonstrates.* `serializer.save()` is the base class's method. Inside it, DRF
calls `self.create(validated_data)`, and because `self` is a `RegisterSerializer`, the
override shown under Inheritance runs and creates a user with a hashed password. Likewise,
`is_valid()` dispatches to my `validate_username` and `validate`. The view also shows a
security decision: it returns the same 201 whether or not the email is already
registered, so the endpoint can't be used to discover which emails have accounts.

---

## 2.3.7 Coding standards

The project's standards are written down in `docs/coding-conventions.md` and enforced by
CI on every push:
- `ruff` lint and format, line length 100, rule sets E/F/I/UP/B
- `pytest` must pass before anything merges

The excerpts below come from three different files I wrote and show those standards in
practice.

**1. Module docstrings that explain *why*, not just *what*** (`backend/accounts/views.py`)

```python
"""
Registration, login, account deletion, and saved-campsite endpoints.

Registration deliberately returns the same 201 response whether the email is fresh or
already belongs to another account, and simply skips creating a second row in the
latter case. Anything else -- a distinct error, a different status code -- would let an
attacker use this endpoint to check whether an email address has an account here.

Login and register are rate-limited per client IP (TM05-88, throttling.py), which slows
password guessing and mass sign-ups without touching any other endpoint.

Login treats "no such user" and "wrong password" identically: authenticate() returns
None for both (Django's ModelBackend runs a dummy password hash for the former so the
two cases don't even time differently), so there is nothing extra to special-case here.

Logout deletes the token row rather than marking it inactive. DRF tokens carry no expiry
and no refresh flow, so the row's existence *is* the session -- deleting it is the only
thing that actually revokes access. A client that keeps using the old token gets 401 from
then on, which is what "signed out" has to mean on the server and not just in localStorage.

Account deletion relies on CASCADE alone. Every foreign key to the user cascades: the auth
token (DRF's Token.user), saved campsites (SavedCampsite.user), scoring weights
(ScoringWeights.user) and Django's own admin log; group and permission memberships are
many-to-many rows Django removes with the user. A test walks the user model's relations,
so a future non-cascading key fails CI rather than leaving orphans behind.
"""
```

*Standard applied.* Every module opens with a docstring that records the design decisions
a reader couldn't recover from the code alone. Here those are the security reasoning
behind each endpoint, and the Jira story keys (`TM05-88`) that link the code to its
requirement.

**2. Units in names, type hints, named constants** (`backend/routing/access.py`)

```python
EASY, MODERATE, HARD, UNKNOWN = "easy", "moderate", "hard", "unknown"
CLASSES = (EASY, MODERATE, HARD, UNKNOWN)
LABELS = {
    EASY: "Easy access",
    MODERATE: "Moderate access",
    HARD: "Hard access",
    UNKNOWN: "Access unknown",
}


def _duration(seconds: float) -> str:
    minutes = max(1, round(seconds / 60))
    hours, minutes = divmod(minutes, 60)
    if hours == 0:
        return f"{minutes} min"
    return f"{hours} h {minutes:02d} min" if minutes else f"{hours} h"
```

*Standard applied.* The project rule is "put the unit in the name". That's why this module
uses `distance_m`, `gain_m`, `time_s`, `approach_m` and `cell_m` throughout (see the
`classify` and `site_access` signatures under Abstraction), so a metre is never mistaken
for a kilometre or a degree. Every function has type hints, including modern `X | None`
unions. Magic strings are defined once as named constants. Module-private helpers are
prefixed with `_`.

**3. A class docstring documenting the API contract** (`backend/accounts/serializers.py`)

```python
class SavedCampsiteSerializer(serializers.Serializer):
    """One saved campsite, flattened for a list view.

    `id` is the campsite's source_id -- the same string the map API puts in each GeoJSON
    Feature's `id` (docs/api.md#feature-id) and the same string the save/unsave endpoints
    route on. Keeping all three identical is what lets the frontend mark which pins on the
    map are already saved without a second lookup, and it is why the internal primary key
    stays unexposed here as it is everywhere else.

    The properties mirror the map API's campsite layer (name, site_type, reservable,
    capacity) so that a saved row and a map feature describe a campsite the same way.

    Coordinates are flat floats rather than GeoJSON geometry. A campsite is a Point, so
    this is not a payload-size decision -- full geometry would cost a handful of bytes.
    It is that the two things the frontend does with this list are render a row and call
    flyTo(longitude, latitude), and neither wants to unwrap a nested coordinate array.

    reservable and capacity stay null when the source didn't say. DRF writes None straight
    through without calling the field, so a null reservable is not flattened into false --
    "unknown" and "not reservable" are different answers.

    The display name, score and public land unit (TM05-87) come from the campsite detail
    endpoint's own helpers, so a saved row and the panel always agree. The score uses the
    user's weights (TM05-46), passed in the serializer context as `scoring`.
    """
```

*Standard applied.* Public classes document their contract for the frontend developer who
consumes them:
- which identifier is exposed, and why the internal primary key never is
- why the coordinates are flat
- that "unknown" is kept distinct from "false"

It also follows the project's rule of reusing shared helpers rather than duplicating
logic: the display name and score come from the campsite-detail module, so the two views
can't disagree.

**4. Test naming as specification** (`tests/test_accounts_auth.py`)

```python
def test_login_with_nonexistent_user_returns_401_identically_to_wrong_password(client):
    register(client, username="rania", password="a-strong-passw0rd!")

    wrong_password = client.post(
        LOGIN_URL, {"username": "rania", "password": "totally-wrong"}, format="json"
    )
    no_such_user = client.post(
        LOGIN_URL, {"username": "does-not-exist", "password": "totally-wrong"}, format="json"
    )

    assert no_such_user.status_code == wrong_password.status_code == 401
    assert no_such_user.json() == wrong_password.json() == {"error": "Invalid credentials."}
```

*Standard applied.* Each test name is a full sentence stating the behaviour it
guarantees, so the test list reads as a specification. Each test body follows
arrange / act / assert, separated by blank lines.

---

## 2.3.8 Unit testing

All tests run under `pytest` in GitHub Actions on every push and pull request, and a pull
request cannot merge unless they pass. The most recent CI run on `main` (2026-12-05) passed.

### Tests for `classify()`, `site_access()`, `from_trailheads()` and `NodeIndex` (`tests/test_routing_access.py`)

These are true unit tests: `routing/access.py` has no database, so the tests build a small
hand-made trail graph and check exact answers on it.

```python
"""
Campsite access difficulty (TM05-171): routing/access.py, plain Python with no database.

The test graph, coordinates in metres:

    H1 (0, 0) --- 1 km flat --- A (1000, 0) --- 6 km, +500 m --- B (7000, 0)
                                                                   |
                                                         1 km flat |
                                                                   |
                                               H2 (7000, 1000) ----+

    L (50000, 50000) -- 1 km -- M (51000, 50000): trails no trailhead joins.
"""

H1, A, B, H2, L, M = 1, 2, 3, 4, 5, 6

SETTINGS = {
    "classes": {
        "easy": {"distance_km": 3, "gain_m": 200, "time_h": 1},
        "moderate": {"distance_km": 10, "gain_m": 600, "time_h": 3.5},
    },
    "trailhead_max_m": 300,
    "campsite_max_m": 500,
}


@pytest.fixture
def graph():
    coords = {
        H1: (0, 0),
        A: (1000, 0),
        B: (7000, 0),
        H2: (7000, 1000),
        L: (50000, 50000),
        M: (51000, 50000),
    }
    return Graph(
        coords,
        [
            Edge(10, H1, A, 1000),
            Edge(11, A, B, 6000, ascent_m=500, descent_m=0),
            Edge(12, H2, B, 1000),
            Edge(13, L, M, 1000),
        ],
    )


@pytest.mark.parametrize(
    ("distance_m", "gain_m", "expected"),
    [
        (2000, 50, EASY),
        (3000, 200, EASY),  # on every limit is still within it
        (3100, 50, MODERATE),  # past the easy distance
        (2000, 250, MODERATE),  # past the easy climb
        (9000, 500, MODERATE),
        (12000, 100, HARD),  # past the moderate distance
        (8000, 700, HARD),  # past the moderate climb
    ],
)
def test_classes(distance_m, gain_m, expected):
    time_s = naismith_seconds(distance_m, gain_m)
    access = classify(distance_m, gain_m, time_s, "Garden Trailhead", SETTINGS)
    assert access.access_class == expected
    assert "Garden Trailhead" in access.reason
    assert f"{distance_m / 1000:.1f} km" in access.reason


def test_time_alone_can_raise_the_class():
    # 2.9 km flat is about 35 min; a slow road walk recorded at 70 min is not easy.
    access = classify(2900, 0, 70 * 60, "Loj", SETTINGS)
    assert access.access_class == MODERATE


def test_quickest_trailhead_wins(graph):
    reach = from_trailheads(graph, {H1: "West", H2: "East"})
    # B: from H2 is 1 km flat; from H1 is 7 km with 500 m of climb.
    assert reach[B].trailhead == "East"
    assert reach[B].length_m == 1000
    # A: from H1 is 1 km; from H2 is 7 km downhill.
    assert reach[A].trailhead == "West"


def test_unreachable_site_is_unknown_never_guessed(graph):
    reach = from_trailheads(graph, {H1: "West"})
    access = site_access(reach.get(L), 20.0, SETTINGS)
    assert access.access_class == UNKNOWN
    assert access.distance_m is None and access.time_s is None
    assert "No trailhead connects" in access.reason


def test_site_adds_its_approach_as_flat_walking(graph):
    reach = from_trailheads(graph, {H1: "West"})
    access = site_access(reach[A], 200.0, SETTINGS)
    assert access.distance_m == 1200
    assert access.gain_m == 0
    assert access.time_s == pytest.approx(naismith_seconds(1200, 0))
    assert access.access_class == EASY


def test_node_index_finds_the_nearest_node_within_reach(graph):
    index = NodeIndex(graph.coords, 500)
    assert index.nearest(1100, 50, 500) == (A, pytest.approx(111.80, abs=0.01))
    assert index.nearest(3500, 0, 500) is None  # 2.5 km from A and from B
    # Across a cell boundary.
    assert index.nearest(-10, -10, 500)[0] == H1
```

*What these test, and against which class or function:*
- **`classify()`** (pasted under Abstraction). `test_classes` is one parameterised test
  that becomes seven cases. They pin down every boundary: exactly on a limit is still
  within it (3 km / 200 m is easy), just past the distance or the climb raises the class,
  and past the moderate limit is hard. `test_time_alone_can_raise_the_class` checks that
  the time limit counts independently of distance.
- **`from_trailheads()`.** `test_quickest_trailhead_wins` checks that the multi-source
  search picks the quickest trailhead, not the nearest by straight line. B is 1 km from
  East but 7 km from West.
- **`site_access()`.** `test_unreachable_site_is_unknown_never_guessed` checks the
  project's honesty rule: a site no trailhead reaches is "unknown", with no made-up
  distance. `test_site_adds_its_approach_as_flat_walking` checks the off-trail approach
  is added to the trail distance.
- **`NodeIndex.nearest()`** (pasted under Encapsulation). The tests cover the in-range,
  out-of-range and cell-boundary cases, which exercises the hidden grid through its
  public method only.

The file has 14 test functions (20 cases once parameterised). The most important ones are
shown above.

### Tests for `RegisterSerializer`, `register_view` and logout (`tests/test_accounts_auth.py`)

These are integration tests. They go through Django's test client and a test database, and
they assert on what a client can observe over HTTP.

```python
pytestmark = [pytest.mark.django_db, pytest.mark.integration]

User = get_user_model()

REGISTER_URL = "/api/auth/register/"
LOGIN_URL = "/api/auth/login/"


@pytest.fixture
def client():
    return APIClient()


def register(client, username="rania", email="rania@example.com", password="a-strong-passw0rd!"):
    return client.post(
        REGISTER_URL,
        {"username": username, "email": email, "password": password},
        format="json",
    )


def test_registration_hashes_the_password(client):
    register(client, password="a-strong-passw0rd!")

    user = User.objects.get(username="rania")
    assert user.password != "a-strong-passw0rd!"
    assert user.check_password("a-strong-passw0rd!")


def test_duplicate_email_still_returns_201_but_does_not_create_a_second_account(client):
    register(client, username="first-user", email="taken@example.com")

    response = register(client, username="second-user", email="taken@example.com")

    assert response.status_code == 201
    assert response.json() == {"username": "second-user", "email": "taken@example.com"}
    assert User.objects.filter(email__iexact="taken@example.com").count() == 1
    assert not User.objects.filter(username="second-user").exists()


def test_duplicate_username_is_rejected(client):
    register(client, username="dupe", email="one@example.com")

    response = register(client, username="dupe", email="two@example.com")

    assert response.status_code == 400
    assert User.objects.filter(username="dupe").count() == 1


def test_password_too_similar_to_username_is_rejected(client):
    response = register(client, username="marcydam2026", password="marcydam2026")

    assert response.status_code == 400
    assert not User.objects.filter(username="marcydam2026").exists()


LOGOUT_URL = "/api/auth/logout/"
ME_URL = "/api/auth/me/"


def token_for(client, username="rania", password="a-strong-passw0rd!"):
    """Register a user and return a client already carrying their token."""
    register(client, username=username, email=f"{username}@example.com", password=password)
    response = client.post(LOGIN_URL, {"username": username, "password": password}, format="json")
    return response.json()["token"]


def test_the_revoked_token_stops_working(client):
    token = token_for(client)
    client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
    assert client.get(ME_URL).status_code == 200

    client.post(LOGOUT_URL)

    assert client.get(ME_URL).status_code == 401
```

*What these test, and against which class:* each test maps to one method of the
`RegisterSerializer` subclass (pasted under Inheritance), or to `register_view`.

| Test | What it exercises |
|---|---|
| `test_registration_hashes_the_password` | the overridden `create()`: the stored password is a hash, not the plain text |
| `test_duplicate_username_is_rejected` | the `validate_username()` hook |
| `test_password_too_similar_to_username_is_rejected` | the cross-field `validate()` hook |
| `test_duplicate_email_still_returns_201_...` | `register_view`'s no-enumeration rule: same response, no second account |
| `test_the_revoked_token_stops_working` | logout revokes the token, rather than just returning 204 |

The file has 19 tests in all, including the login test quoted under Coding Standards.

### Tests for `SavedCampsiteSerializer` (`tests/test_accounts_saved_campsites.py`, the listing section)

```python
def test_a_listed_entry_carries_enough_to_render_it_and_move_the_map(auth_client, user, campsite):
    SavedCampsite.objects.create(user=user, campsite=campsite)

    entry = auth_client.get(LIST_URL).json()[0]

    assert entry["name"] == "Marcy Dam"
    assert entry["site_type"] == "lean_to"
    # The coordinates the map needs to fly to, as plain numbers rather than GeoJSON.
    assert entry["latitude"] == pytest.approx(44.10)
    assert entry["longitude"] == pytest.approx(-74.05)
    assert entry["saved_at"]


def test_unknown_reservable_stays_null_rather_than_false(auth_client, user, campsite):
    # The fixture campsite leaves reservable unset, which the model documents as "the
    # source didn't say". Serialising that as false would assert something untrue.
    assert campsite.reservable is None
    SavedCampsite.objects.create(user=user, campsite=campsite)

    entry = auth_client.get(LIST_URL).json()[0]

    assert entry["reservable"] is None
    assert entry["capacity"] is None


def test_one_user_cannot_see_another_users_saved_campsites(
    auth_client, user, campsite, other_campsite
):
    other = User.objects.create_user(username="other", password="another-strong-pw!")
    SavedCampsite.objects.create(user=other, campsite=other_campsite)
    SavedCampsite.objects.create(user=user, campsite=campsite)

    body = auth_client.get(LIST_URL).json()

    assert [entry["id"] for entry in body] == [campsite.source_id]
```

*What these test, and against which class:*
- **`SavedCampsiteSerializer`** (pasted under Polymorphism). The first test checks the
  `get_latitude` / `get_longitude` method fields and the `saved_at` rename. The second
  checks the documented rule that an unknown `reservable` comes back `null`, never `false`.
- **`SavedCampsite` model and the list view.** The third test checks that each user sees
  only their own saved campsites.

---

## Assessment of my evidence

| Item | Strength | Note |
|---|---|---|
| Encapsulation | Strong | Three examples: a private-helper class, frozen value objects, a constraint-enforcing model |
| Abstraction | Moderate | Clear functional and layer abstraction, but no abstract base class of my own (stated above) |
| Inheritance | Strong | Framework subclass overriding three hook methods, plus two model subclasses |
| Polymorphism | Strong | Overrides dispatched by framework call sites (`to_representation`, `__str__`, `save` → `create`) |
| Coding standards | Strong | Four excerpts from four different files |
| Unit testing | Strong | Pure unit tests (no database) and HTTP-level integration tests, each mapped to the class it exercises |
