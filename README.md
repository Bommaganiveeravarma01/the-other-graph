# The Other Graph

[**Play the puzzle**](https://the-other-graph-lab.carefreecloth1024.chatgpt.site/) · [Test a description](https://the-other-graph-lab.carefreecloth1024.chatgpt.site/#agent) · [Open Proof lab](https://the-other-graph-lab.carefreecloth1024.chatgpt.site/#proof) · **Version 1.0.0**

Can a learner solve the same question from the description alone? This React demo shows how two different lines can fit the same words. A teacher can select a point, see the calculation, and compare the original description with a more precise revision.

## Try the demo

Turn the pop-up book with a drag or the arrow keys. Tap the paper crane or choose **Fly crane** to send it over the peaks. The footer switches the lighting between Moonrise, Aurora and Ember. All three scenes keep the source coordinates out of the learner view. The puzzle works without interacting with the illustration.

1. Choose any answer. The notebook reveals two translucent graph layers. Select **Meet** to fold them together at the shared point. Select **Compare** to jump back to the largest visible gap, or drag the ruler to explore. Both lines rise through (0, 1), but at x = 3 one reaches 7 and the other reaches 10.
2. Expand **How the agent checked this**. Inspect the extracted facts, the two possible answers, the coordinates from the second reading, and the run identifier.
3. Select **Add a second point**. Tap the orange diamond or use the arrow keys on the coordinate choices. The slope changes from 2 to 3. Approval waits for a fresh reading of the revised text.
4. Choose **Approve & preview** and switch between **Original** and **Revised**. Approval affects only the open demo. It publishes nothing.
5. [**Test a description**](https://the-other-graph-lab.carefreecloth1024.chatgpt.site/#agent) accepts a short English description, a question and two confirmed source points. Try “The line rises and crosses the y-axis at 1.” Change only the question to see why “rises” gives away the direction. Please use invented examples only.

## Proof lab

Open **Proof lab** or go directly to [the hosted lab](https://the-other-graph-lab.carefreecloth1024.chatgpt.site/#proof). Select **Separate** to lift the two graph layers into 3D. Overlay them to read the scale. Move the yellow ruler with the arrow keys to compare exact heights at 13 regular positions. If the intersection falls between two of those positions, the ruler inserts an exact extra stop. The two lines are examples. There may be infinitely many possible slopes.

Keep the learner’s clues unchanged while editing Source B from (3, 7) to (3, 10) to (3, 5). The matching line changes from Line 1 to Line 2 to neither. The learner still lacks the information needed to choose. Select **Add the missing point** to see why the last source forces a slope of 4/3. Undo restores the incomplete clue. The lab is a separate workspace. Lab edits are temporary and never change the guided learner preview.

## Examples to check

Use the slope question with teacher points (0, 1) and (3, 7). The line rises six units over a run of three, giving a slope of two.

| Learner description | Expected result | What the teacher can do |
| --- | --- | --- |
| A straight line rises from left to right and crosses the vertical axis at 1. | More than one slope fits | Compare two possible lines and supply a second point. |
| A line passes through (0, 1) and (3, 7). | The clues determine the slope | Keep the original text. |
| The slope is 2. | The sentence gives the answer away | Review a replacement with two verified points. |
| A line passes through (0, 1) and (3, 8). | The second height conflicts with the source | Check the source before approving any text. |

## Run locally

Use Node.js 22.18 or newer and npm. No key, account, external model endpoint or database is required.

```sh
git clone https://github.com/Bommaganiveeravarma01/the-other-graph.git
cd the-other-graph
npm ci
npm run check
npm start
```

Open http://127.0.0.1:5197. Set PORT to choose a different port. The server loads the built bundle on startup. Run `npm run dev` to build and start again after edits. `npm run build -- --preview` also creates a standalone file for opening directly from disk. The standalone file labels the model as offline. It embeds the classifier, agent and exact verifier and runs them in the browser. The hosted app runs the agent on its Worker.

## Architecture

```mermaid
flowchart TD
    A[React puzzle or teacher editor] --> B[Worker /api/agent]
    B --> C[Line Reader sees description only]
    C --> D[Extract stated clues]
    D --> E[Exact rational verifier]
    B -->|Question and teacher points| E
    E -->|Ambiguity or giveaway| F[Compose a two-point sentence]
    F --> G[Read proposed text and verify again]
    G --> H[Browser checks evidence and math]
    E -->|Keep original or defer| H
    H --> I[Teacher review]
    I -->|Explicit approval of verified text| J[Learner preview]
```

The visual layer is independent of inference. React manages the current draft, request identity, review and approval. The Worker computes a report. Changing an input invalidates the previous result. The proof lab calls the same arithmetic functions directly in the browser.

## Agent workflow

The guided puzzle and the custom editor both use the same session code and `POST /api/agent`. Send a JSON body under 4 KiB with the question, a description of 3–360 characters and two confirmed points. Example request

```json
{
  "question": "What is the slope of the line?",
  "description": "A line rises and crosses the y-axis at 1.",
  "sourcePoints": [["0", "1"], ["3", "7"]]
}
```

- `server/agent.ts` connects the trained classifier to the extraction and verification pipeline in `server/review.ts`. The trained model classifies the learner’s description alone. Its label routes extraction to coordinate, slope or direction tools. The other extractors check for additional constraints. Unsupported tasks, uncertainty and unparsed quantities trigger teacher review.
- The verifier checks source consistency. With only a direction and one point, the example above permits slopes 2 and 3. Select **Inspect clues** to open these extracted facts in Proof lab. Edits there are exploratory. Use **Edit inputs** to change the actual text or source.
- For an ambiguous description or a direct giveaway, the agent creates a two-point sentence, passes it through the reader again and verifies its newly extracted facts. A revision is offered only when a unique answer agrees with the teacher’s source and the direct answer clue is gone.
- A correct description stays intact. Contradictions and unsupported questions pause for review. Approval is explicit and local to the current session. Editing inputs clears the prior report and any approval. The learner view shows only the current question and selected description.
- For the grid-reading fixture, the service accepts optional `sourceLabels.P` for input compatibility. Coordinates are discarded and the task is deferred. No setup flags, supplied verdicts or pre-extracted facts are accepted.

## What runs where

- React and TypeScript handle the learner and teacher screens. Three.js builds the open book, folded peaks, trees and articulated crane from custom geometry. The renderer draws on demand. The 2D canvas fallback projects the same meshes when WebGL 2 is unavailable. Reduced motion replaces the flight with an immediate change of pose and disables transitions. The graph uses accessible HTML controls, perspective transforms, SVG, exact text values and a table. The graph and review workflow work independently of WebGL.
- The separate classifier endpoint accepts POST requests to `/api/read` with exactly `description` (3 to 360 characters) and `question` (slope or direction). It rejects additional fields including source points. The app does not store input or call an external inference provider. A host may log request metadata. Speech uses the browser’s voice service.
- **Line Reader 1.0** runs on each request. A four-class multinomial logistic regression uses a learned weight matrix, text unigrams and bigrams, and hand-designed features for coordinate patterns and mathematical language. The model classifies partial clues, coordinate pairs, stated slopes and unsupported material. Rules then choose a limited wording check, identify evidence and defer uncertain cases to the teacher. The model score is uncalibrated.
- `npm run train` fits the weights in `server/model.json` from the 100 synthetic examples in `scripts/training.json`. Rebuild and rerun tests after retraining. The separately authored 20 examples in `tests/unseen.json` only evaluate structure labels. All 20 matched in this build. The guided example is part of training. These results do not establish classroom accuracy or general reasoning ability.
- `scripts/build.mjs` bundles React, the font and the Worker into `dist/server/index.js`. The Node preview uses the same fetch handler as the hosted deployment. Runtime licenses are included in THIRD-PARTY.txt and at /licenses.txt. The deployment identifier is specific to a hosting account and is unnecessary for local use.

## Exact verification

The browser and the POST endpoint `/api/verify` use the same pure TypeScript function in `server/proof.ts`. The lab runs it locally after each edit. The endpoint accepts JSON with a 4 KiB limit. Example input

```json
{
  "task": "slope",
  "source": [["0", "1"], ["3", "7"]],
  "facts": { "points": [["0", "1"]], "direction": "rises" }
}
```

Use exactly two confirmed source points. Supply zero to eight learner points, an optional slope and an optional direction (`rises`, `falls` or `level`). All coordinates and slopes are strings. Use integers, terminating decimals or fractions, with up to six digits per part. Blank values, zero denominators, extra fields and scientific notation are rejected. The task can be `slope`, `direction` or `read`. The last option always defers grid reading to a teacher. The API returns the source calculation and is intended for the teacher view.

1. Reduce all numeric inputs to integer fractions with BigInt. Collapse duplicate points. Reserve floating-point conversion for drawing. Review vertical lines, identical source points and a rise-or-fall question about a horizontal line.
2. Check every clue against the source before testing for an explicit answer. A contradiction needs source confirmation. A description that states the requested answer needs revision.
3. Two compatible points with different x-values determine the slope. A level line fixes slope zero. A known slope fixes direction. Otherwise, construct two distinct answers using only the learner’s clues and check both against every clue. For direction the lines must have opposite signs.
4. If a repair is appropriate, retain one compatible point when possible and add a second confirmed point with a different x-value. Recheck the point pair and require a unique answer before offering it. No automatic repair for a contradiction or unsupported task.

## Reproduce the checks

`npm run check` type-checks, builds, and runs 141 automated tests. Two scene tests check projected vertices through 1,617 camera and crane poses and compare the geometry across the three lighting choices. The integrated suite in `tests/agent.test.mjs` drives the same request and session logic as the React UI using the original inputs from `tests/acceptance.json`. Only each fixture’s input goes to the service. The suite checks the built Worker, verdict, evidence, learner copy, revision, approval, undo and timeout where applicable. The earlier isolated tests in `tests/proof.test.mjs` still supply facts directly as a separate check.

To run the integrated suite against the signed-out public endpoint, use the following command after installing dependencies and building locally.

```sh
AGENT_URL=https://the-other-graph-lab.carefreecloth1024.chatgpt.site node --test tests/agent.test.mjs
```

Case 10 uses a six-second delay at the test client boundary and the production five-second deadline. The retry is a fresh request. The test confirms that the late response cannot replace the new result. To reproduce the timeout in a browser locally, start the preview with `DELAY_FIRST_AGENT_MS=6000 npm start`. Choose an answer, wait for the warning and select **Retry**. This setting affects only the first agent response on that local process.

For a separate check, use Python 3.9+ with the same Node.js installation.

```sh
python3 tests/math-oracle.py server/proof.ts
```

The default seed is 20261226. The reference implementation uses Python Fraction arithmetic to check 2,206 generated and fixed cases, including 1,202 example lines and 801 proposed revisions. It checks the revised points, source coefficients, expected answers and verdicts. The test uses no network service.

## Challenge checks and recovery

The test file `tests/challenges.json` contains 40 diagnostic descriptions and 12 reserved examples. The old release matched 32/40 diagnostic expectations. After parser changes, the first run on the reserve matched 11/12. The final case required recognizing a third point introduced by “also”. All 52 are now regression examples. The training examples and classifier weights were kept unchanged.

- Select **Falling line** in the editor, then **Check description** and **Add a second point**. Keep (2, −1) fixed and choose between (−1, 5) and (−1, 8). The slope changes from −2 to −3. The choice is computed for either source endpoint when one point is shared, one example matches and both possible heights fit the input format.
- Select **Two mismatches** and run the check. **Next mark** moves the exact ruler to each conflicting x and underlines the corresponding words. A disagreement prevents approval.
- `src/checkReply.ts` uses the model labels returned by the service to repeat extraction and arithmetic against the submitted draft. Evidence, the trace, both proofs and the proposed learner text must agree. The browser can check consistency but cannot independently establish that the classifier understood a sentence.
- Start `FAIL_AGENT_AT=2 npm run audit:ui` after building. Choose a puzzle answer, open the point review and change the height. The local model fails on the second request. Retry should restore review of the changed draft. Undo should recheck the original. The switch is restricted to the local preview process.
- `tests/recovery.test.mjs` covers 15 malformed requests, 17 connection or response failures, first and second model reading outages, cancellation and out-of-order results. `tests/challenge.test.mjs` also checks 72 generated variations locally. To recheck the 52 language examples against a built deployment, use the command below. The training overlap check and generated variations always run locally.

```sh
AGENT_URL=https://the-other-graph-lab.carefreecloth1024.chatgpt.site node --test tests/challenge.test.mjs
```

## Interaction and accessibility checks

- Tab to **Skip to content**, then use Enter or Space on the named buttons. Choose **Reading options** for larger type, higher contrast or reduced motion. Escape returns to the opener. The page also follows the system motion preference.
- Each graph layer has a number, a line pattern and a marker shape. The text below the plot identifies the current heights and difference. Use the ruler’s arrow keys, Home or End. The height choices offer keyboard alternatives to tapping the plotted points. Expand **How the agent checked this** for a table of values at the source coordinates.
- In review, changing the height replaces the source and immediately clears the old verification. The graph stays mounted and recalculates with the previously extracted clues. Approval remains unavailable until the agent has verified the new wording. If neither example matches a custom source, the dotted line shows the actual correction.
- After a build, run `npm run audit:ui` instead of starting the ordinary preview. Use the local button below the footer or Alt+Shift+A to scan the visible state with axe-core. This also checks selected containers for overflow and measures controls or their label targets against 44 CSS pixels. The local report is excluded from the hosted and standalone builds. Use `DELAY_FIRST_AGENT_MS=6000 npm run audit:ui` to test the loading and timeout screens.
- Repeat at narrow phone widths, landscape and desktop. Verify keyboard focus, the spoken labels exposed by the browser, pointer selection, error recovery and a complete run without sound. Automated scans can leave gradients for manual contrast review. The regression suite measures representative color pairs. Device screen-reader testing and evaluation by learners are separate from these checks.

## Limits

This is a bounded agent with a trained English text classifier, explicit extraction rules and exact tools. It handles straightforward descriptions of nonvertical lines and slope or direction questions. The reader can miss unfamiliar phrasing, so a teacher should check the highlighted evidence. A template produces the proposed sentence. Unclear tasks and contradictions stay with the teacher. The guided example is represented in the training set. The ten workflow cases exercise specific behavior and do not establish general accuracy or certify accessibility.
