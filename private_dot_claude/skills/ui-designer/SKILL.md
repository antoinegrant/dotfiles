---
name: ui-designer
description: "Design the interface of a product before it is built: interview the user on screens, content order, states and look, write DESIGN.md, draw wireframes as static HTML, get approval, and hand over to the architect. Use after the product doc exists (PRODUCT.md) and before the architect, when the product has any screen, or when asked to design, restyle or review a UI. UI tasks are verified against the design (see references/verify.md)."
---

# UI designer

Why this skill exists: a UI built from "clean and minimal" and nothing else ships as browser defaults. The look, the order of things, and every state are decisions, and the user owns them. Output: `DESIGN.md` at the git root next to `PRODUCT.md`, HTML wireframes in `design/src/`, and their PNGs in `design/`.

## Ground rules
- Start from PRODUCT.md. If it is missing, send the user to the `product-interviewer`. Never invent product content or rules; design what it says.
- The user owns every decision. Interview in several rounds of concrete questions (recommended option first, with a one-line reason), not one generic round. "Clean" and "minimal" are not answers: ask what they mean (type size, density, colour count, spacing, what is allowed to move).
- Never commit unless asked. Ask before adding a dependency (verification needs Playwright, see `references/verify.md`).
- For an existing UI, look at it first: run it, take screenshots of every state, and show the user what is there before proposing changes.

## 1. Interview
Cover, in rounds, with defaults offered:
1. **Who, when, on what.** Device and width (desktop, phone), how often, what they want in the first five seconds.
2. **Each screen's one job**, and what the user does next. List the screens and the path between them.
3. **Content and its order**, taken from PRODUCT.md: what is the headline, what is detail, what is hidden until asked. Real sample data, not lorem ipsum (ask for a sample file or numbers).
4. **States.** For every screen: first visit, loading, partial (some data in, some pending), empty, error (and what the user can do), success, and the awkward real cases (very long names, thousands of rows, one item, no data).
5. **Look.** Ask for two or three apps or pages they like and one they dislike, then turn that into specifics: type scale and typeface, line length, spacing scale, colour (neutrals plus at most one accent), contrast, radius, density, icon use, motion (none, subtle, what triggers it).
6. **Accessibility and responsiveness**: keyboard path, visible focus, contrast target (WCAG AA), reduced motion, widths to design (default 1440 and 390).
7. **Must not**: things that would make the user close the page.

## 2. Write DESIGN.md
Use `references/design-template.md`: screens and flow, content hierarchy per screen, a state table, design tokens, components, accessibility, responsive rules, microcopy, and a one-paragraph **design brief per screen** that the HTML wireframe can be built from. Keep it to what was decided; mark open questions.

## 3. Wireframes as HTML
Static HTML, one file per screen state in `design/src/<screen>-<state>.html`, sharing one stylesheet of the tokens (CSS variables, light and dark through `prefers-color-scheme`) and the product's real font stacks, with real sample data and exact microcopy from DESIGN.md. No scripts, no framework.
1. **Structure first**: build every screen and state, render to PNG at each width in DESIGN.md (headless Chrome through Playwright: a small `design/render.mjs`; `playwright-core` with `channel: 'chrome'` needs no browser download and is not a project dependency until the project sets up Playwright), and LOOK at each PNG yourself against the brief (hierarchy, order, states, overflow, wrapping). Fix what is wrong before the user sees anything.
2. Show the user the PNGs and tell them the HTML files can be opened in a browser. Iterate until the structure is approved.
3. Keep `design/src/*.html` and the PNGs in the repo; they are what builders and verification compare against.
Figma is optional: its MCP server is limited to 20 calls a month on a free Starter plan or a View seat (writes and screenshots count), and Pi is not in Figma's client catalog (it works only by registering as "Claude Code"). Use it only if the user has a paid Full or Dev seat and asks for it.

## 4. Approval
Show the frames, state by state, with the screenshots. The user approves explicitly, screen by screen. Record "Approved <date>" per screen in DESIGN.md. Changes after approval go back through this step.

## 5. Hand off to the architect
Tell the user the next stage is the `architect`. It reads DESIGN.md and makes UI tasks that name their frames. Every UI task gets the visual check in `references/verify.md` in its acceptance checks and the definition of done.

## Done when
- DESIGN.md exists, has no unmarked open question that blocks building, and covers every screen and every state in the state table.
- Approved frames are in `design/` (HTML sources in `design/src/`), and each screen says Approved with a date.
- The user has seen real-data screenshots, not boxes with lorem ipsum.
