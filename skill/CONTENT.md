# The content file

An Atlas's content is one JSON file, `.atlas/atlas.json`. The page draws it; you never position anything. After every change, run the check and fix what it lists.

The map is drawn and tested only once everything else is right, so map problems can appear in a later round. If the check reports one, change the content: shorten a label, merge two parts, or drop a minor connection. Never edit the page. The map has to fit a laptop's screen. Triggers, main work and memory stand on top of each other in the middle, so keep those to about 20 pieces together.

## Shape

```json
{
  "format": 1,
  "name": "Corner Bookshop",
  "line": "What it is, in one sentence.",
  "notCovered": "What you left out, and why if it is not obvious.",
  "snapshot": { "date": "2026-12-25", "commit": "1a2b3c4", "version": "1.4.0" },
  "parts": [{
    "id": "backend", "name": "Backend", "role": "work",
    "does": "checks everything, then saves it",
    "line": "One sentence.",
    "anchor": { "file": "shop/app.py", "symbol": "app" },
    "pieces": [{ "id": "orders", "name": "Orders", "line": "One sentence.", "anchor": { "file": "shop/orders.py" } }]
  }],
  "connections": [{ "from": "backend", "to": "db", "label": "read and save", "line": "One sentence.", "anchor": { "file": "shop/database.py" } }],
  "flows": [{
    "id": "order", "name": "Place an order", "line": "From what, to what.",
    "anchor": { "file": "shop/orders.py" },
    "whatIfs": [
      { "id": "dbfail", "question": "What if saving the order fails?" },
      { "id": "fail", "question": "How many payment tries fail?", "options": ["None", "1", "2"] }
    ],
    "steps": [
      { "id": "c1", "at": "orders", "title": "Save it", "text": "One or two sentences.", "carries": "order", "when": { "dbfail": false, "fail": [0, 1] },
        "more": { "what": "What the code really does.", "why": "The reason somebody wrote down.", "whyFrom": { "file": "shop/database.py", "quote": "so a lost reply never orders twice" } } },
      { "id": "c2", "at": "orders", "title": "Undo it", "text": "One or two sentences.", "bad": true, "when": { "dbfail": true } }
    ]
  }]
}
```

The example is shortened: every path through a flow needs at least two steps.

## Roles decide the position

| `role` | Meaning | Position | At most |
|---|---|---|---|
| `people` | What people use | Left | 4 |
| `trigger` | What starts work by itself | Top | 4 |
| `work` | Where the main work happens | Middle | 6 |
| `memory` | What is remembered | Below the middle | 4 |
| `outside` | Outside help | Right | 4 |

Use 2 to 9 parts in total. List 2 to 9 pieces in a part, or none.

The page tells the reader what each position means, so choose the role by what the part is to this codebase, not by where you want it. `outside` is for services, programs and people's files that the codebase talks to while it runs. Leave out libraries it is built with. A role may have no part at all, such as `memory` in a program that remembers nothing.

If the codebase is a tool, a library or a skill, `people` is whatever someone touches or types, and `outside` is anything it works on or calls that it does not own.

## Rules

- **Ids** are lowercase letters, numbers and dashes, starting with a letter. Parts and pieces share one set, so no id may appear twice.
- **`snapshot`** needs a `date`: the day you read the code. Leave out `commit` or `version` if there is none, or if the codebase holds several apps with different versions.
- **Connections** run from who asks to who answers. To find them, search the code for who imports, calls, reads or writes each part, because somebody who changes that part relies on the arrows to see what else depends on it. The arrow starts at the part that really does it, not at one that passes the result on. If one is too minor for an arrow, name it in the `line` of the part it depends on.
- **Every part** has at least one connection. If it has none, leave it out and name it under `notCovered`.
- **Steps** happen `at` a part or piece: the one whose code really does it, not the one that asked for it or reports the result. A step may only move between parts that are connected, in either direction. The arrow comes from the step before, unless `from` names who really sends it. Set `from` whenever that is not the step before, such as a reply sent by the backend after it saved to the database. An answer comes from whoever gives it: when an online service replies, the arrow comes from the service, not from the part that asked. That part must already have a step above. If a step's answer comes from something that a `memory` part holds, give that part a step or name it in the text, or it looks as if the sender knew it by heart. A step that no step above leads to, such as a timer, a second program or the person doing something new, has `"starts": true` instead of `from`. It gets a dot and no arrow. Never let something that only holds data, such as a file or a table, be the sender of a decision: set `from` to whoever read it and decided.
- **`carries`** names what travels along the arrow that arrives at this step. If something is not sent or never arrives, the step is `at` the part that fails to send it.
- **What-ifs** without `options` are on/off switches, matched by `true` or `false`. With `options`, `when` lists option numbers, counting from 0. A step without `when` always shows. If `when` names several what-ifs, all of them must fit; for a step that belongs in two separate cases, write it twice, each with its own id and `when`. The first option, or a switch that is off, is the usual case.
- **The page hides a what-if while it changes nothing**, given the other choices. So when one answer rules another question out (someone who is not signed in cannot already be a member), write the `when` conditions so that the second question has no effect there, and it disappears. Never leave a combination that cannot happen. If two questions always exclude each other, ask one question with several options instead.
- **`bad`** marks the step where something goes wrong, also if the program recovers from it, and the last step if the person ends up without what they came for. Steps in between are not marked. If the usual case itself always fails, say so in the flow's `line`. Choosing an answer that leads to one turns red; every other choice stays neutral. Do not mark a step `bad` because it is merely unusual, or because a person chose to stop, such as a caller who hangs up.
- **Anchors** point to a file or folder inside the codebase. Add `symbol` (a function, class or constant) when there is a clear one. Never use line numbers, because they go stale. Never point to a file that holds secrets, except as SKILL.md allows for a key inside ordinary code.
- **A flow** passes through at most 6 parts, and shows 2 to 12 steps in every case. A flow's `anchor` is where it begins. A step links to its part or piece's file, unless you give it an `anchor` of its own.
- **`{backend|the server}`** in a sentence colours those words like the part they name. The words after the bar are needed: they are what the page shows.

## Limits

The check enforces these, counted in characters.

| Where | Limits |
|---|---|
| Atlas | `name` 40, `line` 180, `notCovered` 200 |
| Part | `name` 22, `does` 44, `line` 240 |
| Piece | `name` 24, `line` 240 |
| Connection | `label` 24, `line` 240 |
| Flow | `name` 40, `line` 120; 1 to 6 flows, each with at most 4 what-ifs |
| What-if | `question` 60; 2 to 6 options of 24 each, or none for a switch |
| Step | `title` 40, `text` 230, `carries` 24 |
| `more`, on a part, piece or step | `what`, `why` and `watch` 360 each, 650 together |

## Elaborations

A part, a piece or a step may have `more`. The page keeps it behind an "Elaborate more" button and shows its paragraphs as "What happens", "Why" and "Watch out". Each of the three is optional, and so is `more` itself. Most have one paragraph.

The short text stays short and still makes sense alone. Nobody should have to press the button to follow a flow. Never move something out of the short text that a reader needs to understand the next step, and never loosen it because the detail is below.

**Where to put one.** Where a curious reader would ask "how exactly?" or "why like that?", and the code has a real answer: a rule with conditions, an order that matters, a limit, a choice between ways of doing it, what happens when it fails, something done in an unexpected way. The test: name the condition, number, order or outcome that the short text does not have. If you cannot name one, the element gets no `more`. There is no number to reach; a flow of taps and screens may have none. The button tells the reader that something is there, so an empty one costs trust. A part needs one only for something that its pieces do not already say.

**What to write.**

- `what`: what the code does at that point, in the order it does it, with its real conditions, numbers and outcomes. Say what is compared with what, what is kept, and what happens if it does not work out. This is the detail the short text left out, not a second summary.
- `why`: a reason that somebody wrote down. See [Reasons](#reasons).
- `watch`: something that would catch out a person who changes this or relies on it. Most elaborations do not need one, but always say so when the code changes, deletes or sends something that is not its own: another program's files or login, the person's own files, an account elsewhere. A fault in the code goes here too, as a [possible bug](#possible-bugs).

**How to write it.**

- Same plain words as everywhere else: going deeper means more of what happens, not more code. Describe what a function does instead of naming it, and what a set of fields holds instead of listing them. Name a table, setting or file only when the reader would need the name to find or change it, inside backticks.
- Read it as someone who sees only this page. Do not refer to a detail that was never mentioned, and explain any technical word you cannot avoid.
- Answer a question where it comes up. If following a flow raises it, the step answers it, because someone reading a flow does not see what is written on the map. A piece's own elaboration then covers what the flows do not show. They may share a sentence, not a whole paragraph.
- Give each fact one home: the place where it matters most. Before you add a `more`, look for the same fact elsewhere in the atlas. If it is there, this element gets no `more` for it; if a reader needs it here too, the short text says it in a few words.
- The one exception: if two steps stand for the same moment in different cases, give both the same elaboration, as long as all of it is true in both and explains both. If what happens differs, write one for each.
- A step's texts are shown in every case the step is shown in, so they must be true in all of them. Do not count or name the steps around it ("the next two steps"), because they differ from case to case.
- What a library or an online service does counts too, if you read it in its own code or documents, for the version the codebase uses. Say who does it: "The Telegram library ...". If you could not read it, say only what this codebase asks of it.
- Read the code of that exact place again before you write. Details are where mistakes hide: check every number, every "if", and which of two similar functions is really called. The commonest mistake is a true rule without its exception ("every request is checked", "anyone may delete it"), so for each rule look for the case where it does not hold, and compare what you wrote with the other places in the atlas that mention the same thing.

## Reasons

Most code does not say why it is the way it is, so most elements have no `why`. A reader takes a likely reason for a fact, and builds on it.

Work from the words to the `why`, not the other way round:

1. While you read the code, note every place where somebody gives a reason: a comment, a document, a decision record, a commit message, the name of a test, text on the screen.
2. Write a `why` only for those. Say what those words say, in plain words, and nothing more.
3. Put the place and the exact words in `whyFrom`: `{ "file": "shop/database.py", "quote": "so a lost reply never orders twice" }`, or `{ "commit": "1a2b3c4", "quote": "..." }`. The check looks the quote up, and the page shows where the reason is given.

A rule or a decision is not a reason by itself: "Rewards are never taken back" says what was decided, not why, so it is a `what`. If there are no such words, leave `why` out and do not mention that it is missing. What the code does, and what follows from that, is a `what`: "Each person gets 20 links an hour, so one person cannot use them all up." The same holds in every other text: "because" and "so that" may say what the code itself shows, never what its makers wanted.

## Possible bugs

When the code does something wrong, the reader must be able to tell that from a deliberate choice. Put it in the `watch` of the step, piece or part where someone would run into it, and start with "Possible bug:". Then say what happens and what should happen instead: "Possible bug: if the reply is lost, saving again makes a second order. It should be saved once." Say what the person should get, not how to change the code: a fix that you have not tried may break something else. If a flow passes through the place, put it on that step, because someone who follows a flow does not see what is written on the map. It is reason enough to give an element `more`. If `watch` holds another warning as well, the bug comes first.

It is a possible bug if nothing records it as intended, and it either

- goes against what the code, its comments, its documents or its on-screen text say should happen, or
- loses data or money, exposes something private, leaves the program stuck, or fails without telling the person who is waiting for it.

If the same fault shows in several places, explain it once, where it does the most harm. At the others, the short text says what happens there and where to read on: "The list stays empty (a possible bug, see Join an event)." If it only shows there under a what-if, name that too: "see Join an event, when it is full".

Before you finish, go through the sentences that the check lists as possible faults, and look for others in your own texts: something is lost, stays old, is never told, or contradicts a page or document. Each one is a possible bug, a recorded choice or only odd, by the two lists here. If it is one of the first two, the text must say so.

It is something else if

- a comment, document or decision record gives it as a choice or an accepted limit. Say what was chosen, and add a `why` only if the [reason](#reasons) is given too. A test named after the behaviour ("keeps the old list when a model is missing") is such a record too, so search the tests before you call something a bug. A test that only happens to pass because of it is not;
- it is only odd: say what happens, without guessing at a reason;
- a document describes how things used to be, and the history or the rest of the code shows that the change was meant: the document is out of date, not the code. Say that they disagree.

If a bug has no place in the atlas, such as in a build script that is not shown, tell the person about it in the conversation.

## Areas

An area file, `.atlas/areas/<id>.json`, has the same shape and is named after the part or piece it opens up. Create the `areas` folder if it is missing.

- `name` and `line` describe the area. `notCovered` is what you left out of the area. `snapshot` is the commit and date you read it at.
- Its parts are what is inside the area, plus the few neighbours it talks to. The area itself is not one of them.
- Roles are seen from inside the area. A neighbour is whatever it is to the area, such as `outside` for help it calls on, or `people` for a screen that uses it.
- Ids may repeat those in the main atlas.
- `flows` may be left out.

## Writing

- One sentence per element. Add a second only for something surprising, non-obvious or risky, such as "Signing in protects nothing: no page checks it afterwards."
- Use words a person outside the project would understand. Describe what something does for people before how it works. Explain a special word the first time a reader meets it, on the map and again in each flow, or use a plainer one. That includes the project's own names, and words such as cookie, token, API or JSON.
- Call one thing by one name everywhere, also in what-ifs and labels.
- Say in the first line or in a part's `line` if it is unfinished, a mock-up, or only runs on the maker's own computer.
- Take the way most people really use it as a flow's usual case.
- The last step says how it ended in this case. Give it a different text for each what-if that ends differently.
- Tell a newcomer what would trap them: rules checked in only one place, settings that must match, old files that look alive, documents that disagree with the code. If the code and its documents disagree, describe the code and say so.
- "Always", "never", "only", "all" and "because" need a line of code behind them. Look at the first use, the empty case and the case where the usual setting is changed before you write them.
