# How to write help articles for Dream Journal

The readers use the app. They are not developers. Every article follows the same format, so copy it from
`help/quick-capture.mdx` when you're unsure. The home page (`help/index.mdx`) is the exception: keep its own layout, with the framed picture
and the cards.

## Layout

- Don't write an introduction. The `description` at the top of the file shows under the title and does that job.
- Start with a `##` heading that says what the reader can do, such as "Save the dream at night". Use the plain form of the verb, not "Saving".
- Before each set of steps, write a short lead-in that ends with a colon, such as "To save a dream at night:".
- Use a plain numbered list for steps. Don't use `<Steps>`.
- One action per step. Start with the verb. What happens next can follow in the same step.
- Use `<Tip>`, `<Note>` and `<Warning>` sparingly, outside the numbered list.
- If the article covers problems, put them last under "If something goes wrong", with one `<Accordion>` for each.

## Wording

- Name every button and label exactly as it appears on screen, in **bold**.
- Always say "select", never "tap" or "click".
- When phones and computers differ, name both in one step: "Select **Night** on a phone, or **Night capture** on a computer." Use `<Tabs>` named Phone and Computer only when the steps or pictures need to be separate.
- Phones have a bar at the bottom: New dream, Night, Search, Settings.
- Use everyday words. No file names, code, function names or databases, except the name of the backup file. Supabase may be named only for the person who set up the journal.
- Use sentence case for headings and "you" for the reader. No em dashes.

## Pictures

- Put each picture under the step it belongs to, indented so the numbering carries on.
- Don't use `<Frame>` or a `title`. Write them like this:
  `<img src="/images/name.png" alt="What it shows" style={{ width:"32%" }} />`
- Widths: 32% for a whole phone screen, 45% for part of a phone screen, 65% for a computer screen.
- Every picture needs `alt` text that says what it shows and what is outlined.

## Making changes

- Only write what the app's code shows to be true. If you can't tell, leave it out and say so in the summary.
- Change as little as possible. The owner edits these articles by hand, so leave correct sentences alone, even if you'd word them differently.
- A new article also needs adding to `help/docs.json`.
