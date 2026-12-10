# One tolerance for all geometric checks

Rooms are measured by hand, so every geometric check accepts a **Tolerance** of 5 mm. We define it once for all checks: a **Room** is valid when moving each measured point by at most 5 mm could make it valid. Checking each rule with its own 5 mm of slack let a large clockwise loop pass behind a crossing only 4 mm deep (#25), because "this check ignored the deviation" is not the same as "the geometry is close to valid".

A Room is stored exactly as measured, so whatever reads it, such as the 3D view, must cope with deviations of up to 5 mm: a corner poking 4 mm through a **Wall**, **Footprint** corners touching, an edge folding back on itself.

Each rule is checked on its own against the stored values: a **Ceiling** face may lie up to 5 mm outside the stored **Footprint** even when that **Footprint** is itself off by 4 mm. Moving all points at once to satisfy every rule together would be an optimisation problem, and deviations neither add up nor cancel out this way.

## Criteria

The definition cannot be checked directly, so each kind of rule uses a criterion that applies it. A criterion may reject geometry the definition would accept, but never accepts geometry it would reject. What is derived from a **Room** for display, such as its surfaces, is no criterion, even where it uses the **Tolerance**. A rule of a new kind gets its criterion here, decided while grilling its ticket, before it is built:

- **Lies inside or fits** (a face or **Fixture** inside the **Footprint**, an **Opening** inside its **Wall** or face and below the **Ceiling**, an **Opening** inside the **Wall** it faces seen across the gap, a **Wall** or **Fixture** under the **Ceiling**, a **Beam** below it): no point lies more than 5 mm outside, on its boundary as well as in its area, so geometry enclosing no area is checked too. Below the **Ceiling**, a face counts over its outline grown by 5 mm seen from above, so beside a step between two faces the higher one counts for 5 mm and the lower one beyond.
- **Planar** (a **Ceiling** face): all its corners lie within 5 mm of one plane.
- **No overlap** (a **Footprint**, **Ceiling** face or **Fixture** crossing itself seen from above, **Ceiling** faces overlapping seen from above, the **Footprints** of a **Storey**'s **Rooms** overlapping): every region that is covered twice or wound the wrong way is at most 5 mm thick, meaning no circle wider than 5 mm fits inside it. A **Ceiling** face or **Fixture** may run either way; wrong means against its own prevailing direction. Two **Fixtures** may overlap, as a **Beam** resting on a column does.
- **Rectangle** (a roof **Window** seen from above): every corner lies within 5 mm of the rectangle centred on the corners' mean whose diagonals keep their directions and take their mean length. A closer rectangle may exist, so this errs on the side of rejecting.
- **Coincide** (an **Opening** in a **Wall** and its counterpart in the **Room** it faces): every corner lies within 5 mm of the counterpart's matching corner, both projected onto the **Opening**'s own **Wall**, so a sloped **Window**'s heights at its two sides swap as they should. The definition would allow 10 mm, as both **Rooms** may move; checking each against the other's stored corners errs on the side of rejecting.
- **Minimum size**: what a 5 mm deviation could erase is an input error, not noise, so it is rejected: every **Footprint** edge is at least 5 mm long (an **Opening** refers to its **Wall** by edge index, so a stray edge would shift them), every **Ceiling** face lies at least 5 mm above the **Floor**, and a **Footprint** must enclose an area, as must every **Ceiling** face and every **Fixture** seen from above.

An **Opening** in a **Wall** faces another **Room** of its **Storey** when the nearest edge of another **Room**'s **Footprint** in front of it, outside its own **Room** and at most 1000 mm away, is a **Wall** of that **Room**: room for the thickest common wall built between them, such as 490 mm of brick under 200 mm of insulation, and too little to reach across a shaft. An edge lies in front of it where it turns its outside towards the **Opening**, across the **Opening**'s width less 5 mm at each side, or less a quarter of the width of one narrower than 20 mm, so that a neighbour beginning within the **Tolerance** of its side is not faced; an edge of its own **Room** in between hides what lies beyond. Facing an **Open edge**, or nothing within that distance, it needs no counterpart. Facing a **Wall** over only part of its width, it fails **Lies inside or fits**, as the wall built between the two **Rooms** would run through it; so each **Opening** on an edge another **Room** shares only in part counts on its own.

A bound on a single value, such as a length being positive, is a schema rule rather than a criterion: the **Tolerance** moves measured points, not single values, so a length of −4 mm is an input error, not a deviation (#45).

Tests probe a criterion inside and outside the **Tolerance** (such as 4 mm and 6 mm), not at exactly 5 mm: there the polygon approximating the round offset decides, and the criterion may answer either way.

## Considered Options

- **Snap, then check exactly**: pull points within 5 mm of an edge onto it. The loop from #25 then merely touches the edge it crossed, and touching has to stay allowed.
- **Normalise on save**: store the snapped geometry. Rejected because the measurements stay the source of truth.
- **Reject a crossing when the far side reaches more than 5 mm beyond the crossed edge**: hard to bound, since in an L-shaped **Footprint** the line through one edge runs through the other wing.
