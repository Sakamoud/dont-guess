# MarketPass

One front door for farmers market permits in California.

Built at the Claude Community x Tavily Build Day, Orange County, December 12, 2026. Track: City Hall Decoded.

## The problem

Every California city runs farmers market permits differently. A manager who wants to open a market applies to the city and the county, and each one has its own permits and paperwork. Vendors then apply to each manager, and bring their own health permit and other documents. The rules sit on dozens of separate government pages. A chatbot that guesses is worse than no answer, because a wrong permit answer costs a fine or a lost market day.

## What it does

**Vendors**

- **Find markets.** Search by city or by market operator (Farm Habit, Raw Inspiration). Each market shows its day, hours, address, contact and the line from the public page that proves it. A market operator also shows how to apply and what it asks of vendors.
- **Operator directory.** Browse the companies and associations that run markets in an area, with logos. Filter without searching again, and open one to see its markets.
- **Apply requirements.** The permits and paperwork a vendor needs for a city or a specific market.

**Market operators**

- **Find vendors.** Farms, bakers and food makers that sell at markets in an area, to invite to a new market.
- **Open a new market.** Type a city. One search finds what the city, the county and the state each require, as one list. Where the pages don't say, it lists the questions to ask and who to call.

**My checklists.** Any result can be saved as a checklist with one click and ticked off. Checklists and past results are kept in the browser's storage on this computer.

Results stream to the screen as each page is read.

## How Claude and Tavily power it

1. **Tavily Search** runs twice per question: the open web, and official government sites only.
2. **Tavily Extract** reads the best pages in full, official pages first.
3. **Claude** (`claude-fable-5-2`, with `claude-opus-5-5` as backup) answers using only that text, returns structured JSON, and copies the sentence behind each claim.
4. **The server checks every quote** against the page text, word for word. An answer with an unproven quote is thrown out and shown as "Not on record". A market listing whose quote doesn't match is dropped. Suggestions while typing come from a Tavily search that a fast Claude model (`claude-haiku-5-5`) turns into a clean list.

Each result shows what ran: results found, pages read, quotes matched.

## Run it

Needs Node 22 or later.

```bash
npm install
cp .env.example .env   # then add your Anthropic and Tavily keys
npm start
```

Open http://localhost:3000.

## Files

- `server.js`: the search, extract, answer and quote-check pipeline, plus the two endpoints (`/api/ask`, `/api/markets`, `/api/company`, `/api/operators`, `/api/suggest`).
- `public/`: the one-page dashboard (plain HTML, CSS and JavaScript, no framework).
- `saved-results.json`: real results saved from live runs, used only if a live call fails.

## Limits

- It only knows what public pages say. Many market managers don't publish vendor requirements, and the app says so.
- A city search returns at most 12 markets, a company search at most 20.
- Not legal advice. Every answer links the page it used.
