# DESIGN.md template

Copy to `DESIGN.md` at the git root. Delete guidance lines. Short sentences; every decision has the user's reason.

```md
# <Product>: design (v1)

Source: PRODUCT.md. Frames: HTML in `design/src/`, PNGs in `design/`.

## Audience and context
Who, on what device and width, how often, what they want in the first five seconds.

## Screens and flow
| Screen | Its one job | Reached from | Leads to |
|---|---|---|---|

## Content hierarchy (per screen)
Screen name: 1) headline element, 2) next, 3) detail, 4) hidden until asked. Real sample values.

## States
| Screen | First visit | Loading | Partial | Empty | Error (and the action) | Populated | Edge cases |
|---|---|---|---|---|---|---|---|

## Tokens
- Type: family, sizes (scale), weights, line height, measure (max characters per line).
- Space: scale (for example 4, 8, 12, 16, 24, 32, 48).
- Colour: neutrals, one accent, semantic (error, warning, success), contrast checked (AA).
- Shape and depth: radius, borders, shadow (none or what).
- Motion: what moves, duration, easing, reduced-motion behaviour.

## Components
Name, purpose, states (default, hover, focus, active, disabled, error), sizes.

## Accessibility
Keyboard path per screen, focus order and focus style, labels, live regions, contrast, target size, reduced motion.

## Responsive
Widths designed (default 1440, 390). What reflows, what hides, what stacks.

## Microcopy
Exact words for headings, buttons, empty and error states.

## Design brief per screen
One paragraph per screen that someone could build the HTML wireframe from without asking.

## Approval
| Screen | Approved | Date | Notes |
|---|---|---|---|

## Open questions
```
