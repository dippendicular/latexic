# Reviewer response manager

Takes you from the decision letter to the response letter, without forgetting a comment.

## How to use it

1. Paste the letter with the reviews. It is sorted by reviewer and split into single comments. Look it over: you can change, add and remove comments.
2. Open a comment, write your answer and what you changed, and set its state. **Take the selected text as the change** copies the passage that you selected in the document.
3. **Write the letter** makes `response/response.tex` with all comments and answers. Comments without an answer are marked with TODO.

## Good to know

- Everything is saved in `response/reviews.json` in your project, so co-authors who share the project have it too.
- The letter is written new each time. Make changes in the comments and not in the letter.
- To get the PDF of the letter, choose `response/response.tex` as the main document in the *Compile* menu, and change back afterwards.

## What is sent

Nothing.
