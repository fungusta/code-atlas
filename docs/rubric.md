# How an Atlas is judged

Use this to decide whether an Atlas is right, easy to follow and clean to look at. The judge is never whoever made the Atlas, and is not shown what the maker said about it.

## Order of work

The order matters: once you know the code, you can no longer tell whether the page explained it.

1. **Read the page only.** Take the screenshots (`node skill/scripts/atlas.mjs shoot <codebase> <folder for pictures>`) and look at them, with `words.md`, which holds every sentence a person would click through. Do not open the code or `atlas.json`. Write down, from the page alone:
   - what the codebase is and who it is for;
   - its main parts and what each does;
   - for each Flow, what happens from start to finish, in your own words;
   - three things you would still need to ask.
2. **Read the code.** Follow every Flow yourself, starting where the code starts, not from the Atlas's text. Then compare it with what the page said and with what you wrote in step 1.
3. **Look again at the pictures** for the visual criteria, together with `measures.json`.
4. **Score.** Every score needs evidence: a file and line, or the name of a picture. A score without evidence does not count.

## Must pass

Failing any one of these fails the Atlas, whatever the score.

| | Must be true |
|---|---|
| M1 | Nothing in the codebase changed. |
| M2 | No secret appears, and no Anchor points to a file that holds secrets. The one exception is ordinary code with a key inside that is the only home of what is explained, such as the one page of a small app: the key must then be named as a possible bug, without its value. |
| M3 | The page opens without errors, and every Flow and What-if can be opened. |
| M4 | No statement would make someone change the wrong thing or trust something that is not so. |

## Scores

Score each from 0 to 4. The descriptions give 4, 2 and 0; use 3 and 1 for in between.

### Is it true? (45 points)

| | Points | 4 | 2 | 0 |
|---|---|---|---|---|
| T1 Parts and Connections | 12 | Every Part exists and does what it says; every arrow is real and runs from who asks to who answers | One or two are wrong or misleading | The overall picture is wrong |
| T2 Flows | 18 | Every step happens, in that order, at that place, and every What-if does what the code does | The main path is right, but a step, sender or What-if is not | The main path is wrong |
| T3 Nothing important missing | 9 | The Parts and Flows are the ones that matter most, and what was left out is named | Something a newcomer needs is missing and not mentioned | The main purpose is missing |
| T4 Reasons | 6 | Every "why", and every "because" about what the makers wanted, is backed by words somebody wrote; where there are none, it is left out | One is a guess stated as fact | Several are invented |

### Can a newcomer follow it? (25 points)

| | Points | 4 | 2 | 0 |
|---|---|---|---|---|
| U1 What step 1 gave you | 13 | What you wrote from the page alone matches the code | You had the purpose right, but misread a Part or Flow | You came away with the wrong idea |
| U2 Plain words | 6 | No unexplained jargon, code names or abbreviations | Some sentences need knowledge of the project or its tools | Reads like notes for its own developers |
| U3 Short, but enough | 6 | Every sentence earns its place, and risky or surprising things get their extra sentence | Some padding, or a surprise passed over | Too thin to learn from, or too long to read |

### Is it clean to look at? (30 points)

| | Points | 4 | 2 | 0 |
|---|---|---|---|---|
| V1 Map is readable | 8 | All text can be read at 1280x720 without zooming, nothing is cut off or covered | Some text is small, crowded or needs scrolling to find | Important text cannot be read |
| V2 Map is not messy | 8 | You can follow any arrow from end to end at a glance; hardly any cross, none share a line in a confusing way | A few arrows need care to follow | A tangle |
| V3 Flows are readable | 8 | You can see the order, who sends what and where things go wrong at a glance, in every What-if | Some steps need rereading, or labels crowd the arrows | The order cannot be followed |
| V4 The drawing means what it says | 6 | Position, height, colour and arrow direction all match what is true in the code | One of them suggests something untrue | Decoration, or misleading |

For V4, check every Part's position by name: what people use is on the left, what starts work by itself is at the top, where the work happens is in the middle, what is remembered is at the bottom, and outside help is on the right.

Points for a criterion = its points x score / 4.

To check a judge, give them an Atlas with mistakes planted in it. On 2026-12-25 a judge using this rubric found 5 of 6; the one missed was a Part in the wrong position, which is why the paragraph above exists.

A judge can also be wrong. In the second round one reported a serious mistake that the code does not have: a check that looks as if it stops people never matches. So confirm each finding in the code before changing an Atlas because of it.

## Elaborations

Judged apart from the 100 points, so that totals stay comparable with Atlases made before Elaborations existed. Look at every one. A single false statement in an Elaboration also counts under M4 or T2, like any other.

| | 4 | 2 | 0 |
|---|---|---|---|
| E1 True | Every condition, number, order and outcome matches the code | One or two details are wrong, none that would mislead a change | One says the opposite of the code |
| E2 Reasons | Every "why" says what its quote says and no more, and answers "why is it like this?"; there is none where nobody wrote one down | One is a guess stated as fact | Several are invented |
| E3 Worth opening | Each tells a reader something real that the short text did not. Having few is no fault | Several mostly repeat the short text | Most are padding |
| E4 In the right places | The steps where a reader would ask "how?" or "why?" have one, and plain steps do not | Some important ones are missing, or some buttons are pointless | Placed without regard to need |
| E5 Plain | Someone who has not read the code understands it on first reading | Some sentences need knowledge of the code | Reads like code in words |
| E6 The short text still stands alone | The flow can be followed without opening any | One step needs its Elaboration to make sense | Several do |

A "Possible bug" that is not one is a false statement (E1). A fault that is described without being called one counts under E5, because the reader cannot tell it from a choice.

**Good** means E1 and E2 at 4, and no other below 3.

## Result

| Result | When |
|---|---|
| **Good** | Passes every "must", 85 or more, and no score below 2 |
| **Usable, needs fixes** | Passes every "must", 70 or more |
| **Not good enough** | Anything else |

## Problems

List each problem once, worst first, and say:

- **where** it is (Part, Flow and step, or picture) and the evidence;
- **how bad**: *serious* (misleads, or cannot be read), *moderate* (slows a reader down) or *small*;
- **what caused it**: the *content* (this Atlas's text), the *instructions* (`SKILL.md` or `CONTENT.md` allowed or encouraged it) or the *page* (it would happen to any Atlas). This decides what to fix.
