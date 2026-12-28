# DryFit

DryFit models a home as measured rooms so its furnishing can be planned and viewed in 3D.

## Building

**Home**:
The dwelling a person furnishes: a house, an apartment or a maisonette.
_Avoid_: House, apartment, property, building, project

**Storey**:
One level of a **Home**, placed at its elevation: the height of its **Floors** above the **Home**'s reference level. All **Storeys** of a **Home** are drawn in the same frame, so their **Plans** lie exactly above one another, and all **Rooms** of a **Storey** share its position in space. An apartment is a **Home** with one **Storey**.
_Avoid_: Floor (as a level), level

**Ground level**:
The height of the ground around a **Home** above its reference level, the same all around it. **Storeys** below it lie underground, such as a cellar. A **Home** need not have one, such as an apartment high up in a block.
_Avoid_: Grade, terrain

**Plan**:
A **Storey**, or one of its **Rooms** alone, seen from above: the **Footprint** of each **Room** it shows with its **Openings** and **Fixtures** in place, and the **Pieces** of the **Furnishing** shown, if any.
_Avoid_: Floor plan, layout

**Room**:
A space within a **Storey**, bounded by its **Footprint**, its **Floor** and its **Ceiling**. Loggias, balconies and terraces are **Rooms** too: only their **Open edges** and uncovered **Ceiling** set them apart. The **Rooms** of a **Storey** never overlap: two neighbours touch, or leave a gap as thick as the wall built between them. Nor do **Rooms** of different **Storeys** overlap in space: a **Room**'s **Ceiling** may reach above the elevation of a **Storey** above, such as a double-height living room, only where no **Room** of that **Storey** lies over it.
_Avoid_: Outdoor area, space

**Name**:
What a person calls a **Home**, a **Storey**, a **Room**, a **Furnishing** or a **Product**, unique among all **Homes**, among the **Storeys** of its **Home**, among the **Rooms** of its **Storey**, among the **Furnishings** of its **Room** and among the **Products** of its **Home**. Two names that differ only in case, or in the characters other than letters and digits that separate or surround their words, are the same name.
_Avoid_: Title, label

## Room geometry

**Footprint**:
The outline of a **Room** seen from above, measured along the inner faces of its **Walls**. Straight edges only, no holes.
_Avoid_: Floor plan, outline, shape

**Floor**:
The flat, walkable bottom surface of a **Room**, level with its **Storey**.
_Avoid_: Ground

**Floor area**:
The area of a **Room**'s **Footprint**, less the chimneys, columns and **Plinths** among its **Fixtures**, but not its **Stairs** or **Beams**. Space under a **Ceiling** of any height and space open to the sky count in full, such as a balcony or a terrace.
_Avoid_: Living area, usable area, net area

**Ceiling**:
The top surface of a **Room**, made of flat faces, so it can slope (e.g. under a roof). Any part of the **Footprint** it does not cover is open to the sky, so no **Room** of a **Storey** above lies over it. Where two faces meet at different heights, the **Ceiling** steps vertically between them.
_Avoid_: Roof

**Wall**:
The vertical inner surface of a **Room** above one edge of its **Footprint**, reaching up to the **Ceiling** along its whole length. It has no thickness and belongs to exactly one **Room**.

**Open edge**:
An edge of a **Footprint** without a **Wall**, such as the front of a loggia or any edge of a terrace.

**Railing**:
A barrier of a given height along an **Open edge**.
_Avoid_: Balustrade, parapet

**Finish**:
How a **Room**'s **Floor**, one of its **Walls**, its **Ceiling** or one of its **Fixtures** looks once built, such as oak parquet or white paint: a colour and, where given, what it is called and, for a **Floor** or a **Wall** laid with boards or tiles, their size, and on a **Floor** which way they run. It belongs to the **Room**, the same in all its **Furnishings**, as only building work changes it.
_Avoid_: Material, covering, surface, coating

## Openings

**Opening**:
A gap in a **Wall** or in the **Ceiling**: a **Door**, a **Window** or a **Passage**. It is rectangular, except that the top of a **Window** in a **Wall** may slope. An opening between two **Rooms** appears once in each of them.

**Door**:
An **Opening** in a **Wall**, closed by one or two hinged **Leaves** or a sliding one, including balcony and patio doors.

**Window**:
A glazed **Opening**, not meant to walk through, even when its sill is at floor level. One frame of glazing is one **Window**, however many panes it holds, and it is fixed glazing if it has no **Leaf**. In a **Wall**, its top may slope, such as under a roof, even down to its sill at one end. The only **Opening** that can sit in the **Ceiling** (a roof window).

**Passage**:
An **Opening** in a **Wall** without a **Leaf** or glazing, such as a doorway to an open kitchen.
_Avoid_: Archway, breakthrough

**Leaf**:
The movable part that closes a **Door** or a **Window**. A **Door**'s is hinged or sliding; a hinged one turns on its hinge side, left or right as seen from inside its **Room** facing the **Door**, and swings into the **Room** or out of it. A **Door** with two hinged **Leaves** has one at each side, meeting between them; both swing the same way, and they may differ in width. A **Window**'s **Leaves** all swing the same way, in or out; fixed glazing has none.
_Avoid_: Sash, panel, wing

**Stretch**:
A part of a **Wall**'s length that no **Opening** breaks: between an end of the **Wall** and an **Opening**, or between two **Openings**. A part no longer than the **Tolerance** is no **Stretch**.
_Avoid_: Pier, section, segment

## Fixtures

**Fixture**:
A fixed part of the building inside a **Room**, under its **Ceiling**, that only building work could remove: a chimney, a column, a **Stair**, a **Beam** or a **Plinth**. A chimney, a column and a **Stair** take up the space from the **Floor** up to the **Ceiling**. Furniture, appliances and sanitary ware, including a fitted kitchen, a heat pump, a free-standing stove or a tiled-in bathtub, are never **Fixtures**: placed in a **Furnishing**, each is a **Piece**.
_Avoid_: Obstacle, built-in

**Beam**:
A **Fixture** hanging below the **Ceiling**, leaving the space beneath it free.
_Avoid_: Joist, girder

**Plinth**:
A **Fixture** standing on the **Floor** and ending below the **Ceiling**, leaving the space above it free, such as a tiled stove, a fireplace surround or the boxing around a pipe run or a cistern.
_Avoid_: Pedestal, block, stove, low fixture

**Stair**:
A **Fixture** connecting a **Storey** to the next one above or below: it appears once on each of the two, in the **Room** it lies in there, with the same outline seen from above.
_Avoid_: Staircase, stairwell

## Furnishing

**Furnishing**:
One way of furnishing a **Room**: the **Pieces** placed in it. A **Room** has any number of them to compare, each with its own **Name**, and the **Room** itself stays the same in all of them.
_Avoid_: Variant, layout, arrangement

**Chosen Furnishing**:
The one of a **Room**'s **Furnishings** the person has decided on. A **Room** has at most one; while it has none, how to furnish it is still open, however many **Furnishings** it has. A **Chosen Furnishing** may still hold **Pieces** that do not fit.
_Avoid_: Favourite, preferred, default, active, final, selected

**Product**:
Furniture, an appliance or sanitary ware a **Home** may hold, such as a sideboard, an armchair or a bathtub: a box of a given width, depth and height, and how it looks: a colour, a 3D model of it or both. It may name its **Brand**. It may say how deep a **Clearance** each **Piece** of it needs and where, and that its **Pieces** may stand in the **Clearance** of other **Pieces**, as a chair or a bedside table does. Many **Pieces** may be the same **Product**. A **Product** made to fit under a sloping **Ceiling**, such as a fitted wardrobe, is cut to the **Ceiling**: its box ends at the **Ceiling** wherever that lies below the box's top.
_Avoid_: Model, article, catalogue item

**Brand**:
The name a **Product** is sold under, such as a furniture store's, or the carpenter's who made it.
_Avoid_: Manufacturer, maker, shop, vendor

**Piece**:
A **Product** placed in a **Furnishing**, set out from one edge of its **Room**'s **Footprint**, whether a **Wall** or an **Open edge**, turned by any angle, and standing on the **Floor** or hanging above it. Its back faces that edge before it is turned, its front lies opposite its back, and its two sides lie between them.
_Avoid_: Furniture item, object, asset

**Clearance**:
The space an **Opening** or a **Piece** needs free for its use. A **Door**, a **Passage** or a **Window** that swings into its **Room** needs it free of **Pieces** on its **Room**'s side: across its width and 600 mm deep in front of it, and wherever a **Leaf** of a **Door** swings into the **Room**, opening to 90°; a **Window**'s **Leaf** wider than 600 mm swings further than its **Clearance** reaches. It starts at the **Floor**, or at a **Window**'s sill, and ends at the **Opening**'s top; where that slopes, at its higher side across the whole width. Fixed glazing, a **Window** that swings out and one in the **Ceiling** have none. A **Piece** has one only where its **Product** says how deep: in front of the **Piece**, such as where a wardrobe's doors open, behind it, at both its sides, at either of them, where one free side is enough, as for a bed in a corner, or at several of these. Each is as wide as the front, back or side it lies at, without the corner between two **Clearances**, and reaches from the **Piece**'s underside to its top. It must lie inside the **Footprint** and below the **Ceiling**, free of **Fixtures** and of other **Pieces** but those that may stand in it; where the **Product** is cut to the **Ceiling**, so is the **Clearance**. **Clearances** may overlap one another.
_Avoid_: Free space, swing area, walkway

**Distance**:
How far a **Piece** stands from what is nearest to it, seen from above, in one of four directions: either way along the edge it is set out from, and either way square to that edge. It is the shortest way in that direction from anywhere on the **Piece** to an edge of the **Footprint**, whether a **Wall** or an **Open edge**, to a **Fixture** or to another **Piece**. An edge counts only where it runs more across the direction than along it, and a **Fixture** or a **Piece** only where the two share some height, so not a cabinet hanging above a sideboard, and where they do not overlap. What the **Piece** touches is at no **Distance**.
_Avoid_: Gap, spacing

## Viewing

**Alignment**:
Where a **Room** lies in the real one it models, as a mixed-reality headset knows it from two corners of its **Footprint** touched there. It belongs to that headset and that **Room**, whoever wears the headset, and is no part of the **Home**.
_Avoid_: Calibration, registration, positioning

## Measuring

**Tolerance**:
The 5 mm by which any measurement of a **Room** may be off. A **Room** whose geometry could be made valid by moving each point by at most 5 mm is accepted as it was entered, whether its parts are measured or **Unmeasured**. The **Tolerance** is also the smallest size that counts: every **Footprint** edge is at least 5 mm long, every **Ceiling** face lies at least 5 mm above the **Floor**, and a **Footprint** must enclose an area, as must every **Ceiling** face and every **Fixture** seen from above. An **Opening** may be smaller than the **Tolerance**, but never empty.
_Avoid_: Margin, slack, snapping

**Unmeasured**:
Said of a **Footprint**, an **Opening** in a **Wall** or a **Fixture** that was not measured in the **Home**, such as one read off a drawing, taken from a maker's data or assumed. A **Footprint** measured only in part stays **Unmeasured**. So is every size an **Unmeasured** one enters, such as the **Floor area** of a **Room** whose **Footprint** is **Unmeasured**.
_Avoid_: Estimated, assumed, approximate, placeholder
