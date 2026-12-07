# Intern Tracker

**English** · [ภาษาไทย](README.th.md)

Track your internship applications on one board, and let an AI assistant find openings for you.
No account and no server: your data stays in your browser.

**Live site:** https://jlkunakorn.github.io/intern-tracker/ · **Try the demo:** https://jlkunakorn.github.io/intern-tracker/?demo

## Features

### Internship board (works without AI)
- Six stages: interested → applied → interview → offer / rejected / withdrawn. Drag cards, or use the dropdown on each card (works on phones and keyboards).
- **Follow-up reminder:** an application still at "applied" after 14 days with no change gets a dashed border.
- **Status history** for every application, and stats that count every stage an application reached.
- **Demo mode** with made-up companies, never saved.
- **Backup** to a JSON file, import it back, or **clear all data** from the browser.

### AI assistant (optional, Gemini)
- **Internship scout:** enter a field, area and period. Gemini searches Google for openings on [InternTH](https://internth.com), [ฝึกงาน.com](https://xn--12cas3c2av3m3a0g7c.com) and [JobsDB](https://th.jobsdb.com), and returns cards you can add to the board with one click.
- **Live activity log:** see what the AI is doing as it works: the model, its thinking, each Google search, each page it reads, time and tokens used.
- The assistant role forbids inventing companies or links; results without a real link are dropped, and the pages Gemini found are listed so you can check.
- **Company analysis:** open a card and press *Analyze*: business, tech stack, the team for this role, fit with your skills (x/10) and sources. Saved on the card.
- **Interview coach:** pick a company from the board to get 6 tailored questions; type an answer and get a score, what was good, what to improve and a better sample answer.
- **Planner:** a 7-day plan from your open applications, notes (put interview dates and deadlines there) and free time.
- **My skills:** one text box every assistant uses.

## Privacy

- Applications are stored in your browser's `localStorage`. Nothing is sent to any server of ours, because there is none.
- The AI tab uses **your own** Gemini API key (free from [Google AI Studio](https://aistudio.google.com/apikey)). The key stays in your browser and is sent only to Google's Gemini API. Do not use it on a shared computer.
- **Clear all data** removes your applications and the key.

## How it works

```
Browser (React)
 ├─ localStorage ............ applications, Gemini key
 └─ Gemini API (streaming) ── Google Search + URL context ── InternTH / ฝึกงาน.com / JobsDB
```

| File | What it does |
|---|---|
| [`src/logic.ts`](src/logic.ts) | Status changes, history, follow-up reminder, stats |
| [`src/storage.ts`](src/storage.ts) | Save, load and validate imported data |
| [`src/ai.ts`](src/ai.ts) | Gemini calls: model choice, streaming, search sources |
| [`src/scout.ts`](src/scout.ts) | The scout's role, prompt, and checks on what the AI returns |
| [`src/roles.ts`](src/roles.ts) | Analyst, coach and planner roles, prompts and answer checks |
| [`src/activity.ts`](src/activity.ts) | Turns the AI stream into the activity log |

Unit tests: [`src/logic.test.ts`](src/logic.test.ts).

## Run it locally

```bash
npm install
npm run dev      # http://localhost:5173/intern-tracker/
npm test
npm run build
```

Every push to `main` is tested, built and published to GitHub Pages by [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Roadmap

- Export the weekly plan to a calendar
- Voice practice for the interview coach

## Built with

React 19, TypeScript, Vite, Vitest, Gemini API.

## License

[MIT](LICENSE)
