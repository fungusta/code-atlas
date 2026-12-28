# Code Atlas

**A skill for Claude Code that turns any codebase into a map you can click through and ask questions about.**

![The map of an app called Cat Type: nine coloured boxes joined by labelled arrows, with a list of things to follow on the right](docs/images/map.png)

Claude reads the code and explains it in plain words. You explore the result in your browser, without having to open the code.

It helps when you:

- join a project and don't know where to start
- come back to your own code after a long time
- have an app that AI wrote for you, and want to know how it works

## Install

You need:

- [Claude Code](https://code.claude.com/docs/en/overview), on your own computer
- [Node.js](https://nodejs.org) 22.20 or newer
- [Git](https://git-scm.com)

Then run this in a terminal:

```bash
npx skills add fungusta/code-atlas --global --agent claude-code
```

If Claude Code was already open, restart it.

<details>
<summary>Install by hand instead</summary>

Download this repository and copy its `skill` folder to `.claude/skills/code-atlas` in your home folder. `SKILL.md` should then be at `.claude/skills/code-atlas/SKILL.md`.

</details>

## Your first atlas

### 1. Make it

Open the project you want to understand in Claude Code, and type:

```
/code-atlas
```

Claude reads the code, writes the atlas and checks it, then gives you a link to open. The first atlas takes a while and uses a lot of tokens, because Claude has several helpers compare the text with the code. Try a small project first.

### 2. Look around

Click a box on the map to read what that part does. Then point at something under **Follow what happens** to see which parts it goes through, and click it to follow it one step at a time.

![A flow called "Type and see the cat", open at step 3, with a longer explanation beside it](docs/images/step.png)

- **Elaborate more** tells you exactly what happens at a step, and what to watch out for.
- **The dashed boxes** are what-ifs. Change one to see what would happen instead.
- **Show me around**, on the map, gives you a short tour.

### 3. Ask about anything

Press **Select and ask**, click whatever is unclear, and type your question. Ask as many as you like. Then go back to Claude Code and type:

```
/code-atlas answer
```

Claude reads the code again to answer them, and the answers appear on the page.

![The question "Does Cat Type remember what I type, like my messages?" with its answer beside the step it is about](docs/images/answer.png)

The pictures show the atlas of [Cat Type](https://github.com/fungusta/cat-type), a small cat that taps along while you type.

## Commands

| Type this | To |
|---|---|
| `/code-atlas` | Make an atlas, or open the one you have. If the code has changed, Claude offers to update it. |
| `/code-atlas answer` | Answer the questions waiting on the page |
| `/code-atlas <part>` | Get a closer look at one part, such as `/code-atlas updater` |

To change something you see in an atlas, press **Copy reference** and paste it into Claude Code, so Claude knows which place you mean.

## Good to know

- **Your code is not changed.** Claude is told to write only inside a folder called `.atlas` in your project. In a Git project, that folder is kept out of your commits.
- **The page runs on your computer**, and other computers can't open it. Claude itself reads your code the same way it does whenever you use Claude Code.
- **Secrets stay out.** Claude is told not to open files such as `.env`, or to put keys in an atlas.
- **It can be wrong.** The text is checked against the code, but mistakes can remain. Each step links to its file, so you can check anything important.

## Common questions

**The page stopped working. What now?**
Type `/code-atlas` again. The page closes itself after a few hours without use. Your atlas and questions are saved.

**How do I update or remove the skill?**
Run `npx skills update code-atlas --global` or `npx skills remove code-atlas --global`. To remove an atlas, delete the `.atlas` folder in that project.

**Does it work with other AI tools?**
It has only been used with Claude Code so far.

## How it works

Claude only writes the text. A script checks that every file it mentions exists and that the map can be drawn clearly, and one ready-made page draws every atlas the same way.

| Folder | What is in it |
|---|---|
| [`skill/`](skill) | The skill itself: Claude's instructions, the page and the scripts |
| [`docs/`](docs) | The [plan](docs/plan.md) and the [reasons behind the big decisions](docs/adr) |
| [`samples/`](samples) | Finished atlases, used by the tests |
| [`tests/`](tests) | The tests. Run them with `npm test`; there is nothing to install. To see what a change did to the page, run `npm run visual`, which needs [Playwright](https://playwright.dev). |

## Contributing

Found a problem or have an idea? [Open an issue](https://github.com/fungusta/code-atlas/issues). A screenshot helps if the page looks wrong.

## License

[MIT](LICENSE). You can use, change and share it, as long as you keep the license text with it.
