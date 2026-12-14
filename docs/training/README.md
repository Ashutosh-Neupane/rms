# Training guide (PDF)

`Trevo-Training.pdf` is the staff training guide with pictures of the real screens.

After you change any screen, rebuild it:

```sh
sh docs/training/make_training.sh
```

This makes a throwaway copy of the local site (never touches the real one), walks through a whole day
(menu, waiter order, kitchen, payment, profit, day-end count), takes the pictures, builds the PDF, and deletes the copy.
The words are in `build_pdf.mjs`; the clicks are in `capture.mjs` and `capture_late.mjs`.
