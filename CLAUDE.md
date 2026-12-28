# Working on Code Atlas

## Prove what a change did

Everything a person sees is drawn from `skill/`. Before you commit a change there:

1. **Predict.** Before the first edit, write down what should look different, on which pages, and that all else stays the same.
2. **Compare.** Run `npm run visual`. It photographs the page before and after, on the same content, and lists every picture that differs by even one pixel. For work that is already committed, name where it began: `npm run visual -- origin/main`.
3. **Account for every changed picture.** Open each one in `.visual/changes/` and match it to the prediction; when many show the same change, open one for each kind of place and check the rest by name. Look at every picture that is only there after, too, in `.visual/after/`. A changed picture you did not predict is a side effect: fix it, or tell the person about it. A predicted change that no picture shows is unproven: add what is missing to `tests/visual/bookshop/` or `tests/visual/views.mjs`, and run it again.
4. **Show it.** Send the person the side-by-side pictures that show the change best, and say how many pictures changed, how many stayed exactly the same, and anything unexpected.

A change that is not meant to be seen, such as a refactor, predicts 0 changed pictures.

If the comparison reports errors, it is not complete, so nothing is proven yet. Pictures stand still: they do not show animations, or whether saving works. Try those in the real page, or test them.

Run `npm test` after every change, whatever it touches.

## Words

Use the terms in `CONTEXT.md`. Record decisions, with what else was considered, in `docs/plan.md` under "Added after the first review".
