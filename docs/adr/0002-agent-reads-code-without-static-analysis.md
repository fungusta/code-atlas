# The agent reads the code itself, without static analysis

An Atlas could be drawn by software that parses code and extracts its structure, which is stricter but needs separate support for every language. We chose to have the agent read the code and draw the Atlas itself, then automatically check that every Anchor points to code that exists. An Atlas is for learning, so we accept that an explanation may sometimes be imprecise; we will revisit static analysis if Atlases prove too inaccurate to learn from.
