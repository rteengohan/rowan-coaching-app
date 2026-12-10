# Outstanding questions

*Last updated: 2026-12-10. The owner (Rowan) answers unless noted.*

| # | Question | Blocks | Default if unanswered |
|---|---|---|---|
| Q1 | Dr. Lee's guide link isn't readable from this environment. Rowan is supplying the steps in stages (Steps 7–9 received). | Step ordering | Follow Rowan's staged instructions |
| Q2 | Name for the new Netlify project (for example `rowan-coaching-app`), and is it OK for an agent to create it at the deploy step? | First deploy | Ask at the deploy step |
| Q3 | Contact address for the Open Food Facts `User-Agent` (it must be public-safe, not a personal inbox). Should we fill in OFF's API usage form? | OFF proxy | A project alias you create, plus the GitHub repo URL |
| Q4 | Which video provider account will you create (Daily, Jitsi-hosted, Zoom Video SDK)? Free-tier limits and recording terms still need checking. | Live embedded video | Simulated call plus Zoom link fallback |
| Q5 | Email provider and sending domain for opt-in reminders (Resend proposed) | Email beyond the test inbox | Test inbox or preview only |
| Q6 | Default quiet hours, and default reminder lead times (for example 24 h and 1 h before calls) | Reminder defaults | 21:00–07:00. 24 h and 1 h. |
| Q7 | How should a client no-show count in the unused-month estimate (as delivered, or flagged)? | Estimate rule | Flag as ambiguous |
| Q8 | Media retention: how long are form clips and voice notes kept, and can clients delete their own? | Storage policy, privacy notice | Client can delete. Coach-set retention. |
| Q9 | Group call size limit, and should group members see each other's names in calls? | Video and group design | Names visible only inside the live call |
| Q10 | Which email is the coach account? (Entered privately in Supabase, never in the repo.) | Step 11 auth | — |
| Q11 | The session's working branch `claude/relaxed-volta-mo8p9o` has no commits beyond `main` (checked 2026-12-10), so no PR was needed. Keep it or delete it? | Repo tidiness | Leave it |
| Q12 | Sign-in method preference: 6-digit email code (best for installed iPhone apps) or magic link? | Step 11 auth | Code first, link as an option |
| Q13 | Agent models: Hollis (payments) runs on Sonnet, with a mandatory Opus security review by Vera. Upgrade Hollis to Opus (higher API cost per task)? | Payments build quality and cost | Sonnet plus Vera's review |
| Q14 | Basil (Open Food Facts) runs on Haiku, the cheapest and fastest model. Keep it, or move to Sonnet if the food work grows beyond barcode lookup? | Cost and quality | Haiku |
| Q15 | Should the class demo's Agents page show Maren and the team's names and personalities to graders, or keep them developer-only? | Presentation | Developer-only, plus screenshots for Step 10 |
| Q16 | Open Food Facts v3.6 marks some nutrient values as **estimates** (`~`, from ingredients). Show them labelled "≈ estimate" but leave them out of daily totals, or count them? | Food totals, client trust | Show them labelled, don't count them |
