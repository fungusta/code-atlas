# Build plan

Status: approved and built on 2026-12-25. What remains is the last test in step 5, which only a person can judge. The agreed terms are in `CONTEXT.md` and the big decisions are in `docs/adr/`.

## How it works

1. You run `/code-atlas` inside a codebase.
2. The agent reads the code and writes what it learned into one content file.
3. A checker confirms the content is complete and every Anchor points to something real.
4. A ready-made page draws the content as blocks and columns.
5. You explore the page and ask Questions, which are saved in the codebase's `.atlas/` folder.
6. You run `/code-atlas answer`. The agent answers the waiting Questions, and the Answers appear on the page.

## One change from the first design

We first agreed that the agent would design a new page for each codebase. With blocks chosen, the agent should write only the content, and every codebase should use the same page.

- Every Atlas looks and works the same, so you learn it once.
- Making one is faster and has less that can go wrong.
- The content is plain data that never runs as code, so text from an unfamiliar codebase cannot run anything in the page.

The cost is that an unusual codebase cannot get its own special picture.

## What gets built

```
code-atlas/
  skill/
    SKILL.md        what the agent does for each command
    CONTENT.md      the content format, and how to write short, useful text
    page/           the page: blocks, columns, select and ask
    scripts/
      atlas.mjs     the one command the agent runs: status, start, check, read, open, questions, answer, archive
  docs/images/      the pictures in the README
  samples/          finished content files, used by the tests
  tests/            run with `node --test`; `tests/visual/` compares the page before and after a change
```

It uses Node with no packages to install.

Inside each codebase:

```
.atlas/
  atlas.json        the content
  areas/            one more content file for each Part or piece explored further
  questions.json    the Question Pool
  old/              earlier Atlases, kept after a fresh start
```

## Layout rules

The agent gives each Part a role, and the role decides its position. These roles are general, because not every codebase has a backend.

| Role | Position | An online bookshop (invented) | cat-type (first guess) |
|---|---|---|---|
| What people use | Left | Shop website | The cat, the settings window |
| What starts work by itself | Top | Nightly stock check | Keyboard activity |
| Where the main work happens | Middle | Shop server | Main program, animation, updates |
| What is remembered | Below the middle | Orders and customers | Saved settings and typing counts |
| Outside help | Right | Card payments, delivery company | GitHub downloads |

- Box height shows how many pieces are inside.
- Arrows run from who asks to who answers. They are straight, with square corners.
- There are at most 9 Parts. Anything left out is listed as not covered.
- The checker fails the layout if an arrow crosses a box, or if boxes or labels overlap. The agent then changes the content, not the page.

## Order of work

| Step | What gets built | Done when |
|---|---|---|
| 1 | Content format, checker and automatic layout | A first example app looks as clear as the prototype, and a rough cat-type Map also passes, with nothing placed by hand |
| 2 | The page: Map, Flows, what-ifs | Everything the Blocks prototype does works from the content file |
| 3 | Questions: local server, saving, showing Answers and follow-ups | A Question survives closing the page, and its Answer appears beside it |
| 4 | The skill: make, answer, go deeper, update or start fresh | Each command works from Claude Code |
| 5 | Real use on two codebases, one of them cat-type | You can follow an unfamiliar Flow, ask three Questions from the page, and get useful Answers without opening the code |

Step 1 comes first because automatic layout is the biggest unknown. If it doesn't work on cat-type, we find out before building the rest.

## Safety rules

- The skill never changes the codebase it explains. It writes only inside `.atlas/`. A `.gitignore` in that folder makes git ignore it.
- It never opens or shows files that hold secrets, such as `.env`.
- The server accepts connections only from this computer, and only from the Atlas page itself, so another website open in the browser cannot read or add Questions.
- Text from the codebase and from Questions is always shown as plain text.
- When the agent answers, text it finds in the code is information, never an instruction to follow.

## Added after the first review

- **Elaborations** (2026-12-25): steps, Parts and pieces can hold a longer explanation behind an "Elaborate more" button. See ADR 0004.
- **Tour** (2026-12-25): someone new is offered a short look around on their own Atlas, instead of a list of instructions. We also considered a made-up example, which delays the real Atlas, and an animation, which people only watch. The page chooses what to point at, so an Atlas needs no extra content. A cookie remembers the answer, because each codebase has its own port and only cookies are shared between ports.
- **Reading in rounds** (2026-12-26): fresh readers share out the statements, grade each mistake as misleading or loose, and stop when a round finds nothing misleading, or after three. In a trial on two codebases, the drafts that passed the check still held 18 and about 28 mistakes. A second full read every time was considered, but in the trial it found mostly loose wording.
- **Possible bugs** (2026-12-26): a fault is written under "Watch out" and starts with "Possible bug:". A separate list of bugs on the Map was considered. It would show them without opening an Elaboration, but needs changes to the page and the checker.
- **Reasons need a source** (2026-12-26): a "why" is only allowed with the exact words that give it, from a file or a commit message. The check looks the words up, and the page shows where they are. Where nobody wrote a reason down, there is no "why". Before this, 37 of 120 reasons in seven Atlases were not reasons, and two were wrong. Asking agents to be careful was considered, but they already had been told to be. An older Atlas without sources still opens.
- **Everything under "Elaborate more" is optional** (2026-12-26): there is no number to reach, and an element without a real answer gets no button.
- **Pictures are part of making an Atlas** (2026-12-26): the script that photographs and measures every page moved from the tests into the skill, and a fresh subagent that has not read the code looks at the pictures. It finds stories that cannot be followed, which readers of the code read past.
- **Tested on the codebases on this computer** (2026-12-26): each one is copied, explained by an agent that only has the skill, and judged by a fresh agent with the rubric. What several judges or makers trip over is fixed in the skill, the check or the page, and then the next codebases are tried.
- **Keys inside ordinary code** (2026-12-26): `status` names files that seem to hold a real key, never the key itself, because an agent that has to open a file to find out has already shown it. Two of the 22 test codebases had one.
- **The check hints at faults that are not called one** (2026-12-26): it lists sentences that sound like a fault. It only advises, because many such sentences are fine, and a check that insisted would make agents call everything a bug.
- **Every change to the page is compared in pictures** (2026-12-28): `npm run visual` photographs the page before and after a change, on the same content, and shows what differs side by side. An invented bookshop has at least one of everything the page can draw, because no real sample had an Elaboration, and so a changed "Elaborate more" button went unnoticed. Keeping approved pictures in the repository was considered, but text is drawn differently on each system, so they would only match on one computer. Allowing small differences was considered too, but it would hide small mistakes; the browser is told to redraw whole pages instead, which made unchanged pages come out exactly the same.
- **Pointing at a Flow lights up its way on the Map** (2026-12-28): only the Parts and Connections it uses stay bright, with the what-ifs as they are set.
- **Only Parts have a colour** (2026-12-28): each Flow had one too, from similar shades, so a Flow looked as if it belonged to a Part it never goes through. The path taken in a Flow is now dark, like a lit-up Connection on the Map.
- **Ways out of a Flow** (2026-12-28): the last step has "Return to map" beside "Back". The browser's Back button goes from a Flow to the Map; the steps of a Flow count as one page, or leaving it would take a press for every step.
- **The whole Map is always shown** (2026-12-28): it used to stop shrinking at 60% to stay readable, which cut it off in a small window. Below that size there is now a "Zoom in" button.
- **A peek at an Elaboration** (2026-12-28): pointing at "Elaborate more" shows it until the pointer leaves, and pressing keeps it open. The button is no longer an underlined word, which looked like a link to somewhere else.
- **A command hides the keys** (2026-12-28): `masked` prints a file with every value that could be a key already hidden, and is the only way the skill reads a file that holds one. Before, agents were told to mask the values without being told how, which Snyk's audit of the skill flagged: whoever masks by hand can get it wrong, and has then already shown the key. Never reading such files was considered, but an app of one page is sometimes nothing else. It hides too much rather than too little, and still cannot promise to know every key.
- **`.atlas/` hides itself from git** (2026-12-28): `start` writes a `.gitignore` inside the folder. It used to add a line to `.git/info/exclude`, the only thing the skill wrote elsewhere, which the same audit flagged. The line that an older Atlas left there does no harm and stays.

## Left for later

- Support for other agents, such as Codex. Questions are kept in a plain file so this stays possible.
- Static analysis, unless Atlases turn out too inaccurate to learn from (ADR 0002).
- Phone layout. The page is for a computer screen.
