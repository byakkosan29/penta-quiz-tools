# Penta Quiz Tools

Write quizzes with an answer key and versions, check them, and export them. Running the test is done elsewhere. Indonesian and English. Works offline.

## Use
Download `Quiz-Maker.html` and open it in Chrome or Edge.

1. **Write questions**: multiple choice (one or many answers), true/false, short answer, essay.
2. **Try & check**: answer your own quiz and see the score.
3. **Save quiz file** to keep it or move it to another device. It contains the answer key.
4. **Question paper** and **Answer key** make Word files.

5. **Copy ... (Google Docs)**: press it, open a new Google Doc (docs.new), paste. Google then stores that text, so check that your company allows it.

**Suggest** on a question gives ready patterns. Fill the `[___]` and write the answers yourself.

Nothing is sent to the internet by the app. A draft stays in the browser on that device.

## Versions and sets
Each question is a topic. Press **+ Version** to write another version of it (up to 5, any question type, same points). **Set** A uses version A of every topic, Set B uses version B. A topic with fewer versions repeats them. Choose the set before you download, copy or try.

## For developers
`node build.mjs` after any change in `src/`. Tests: `python3 -m pytest -q` (Node 18+, Playwright).

This repository is public: never commit real questions or quiz files.
