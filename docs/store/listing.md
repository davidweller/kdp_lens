# Chrome Web Store listing: KDP Research Assistant 0.2.0

Copy for the Developer Dashboard fields, in the order the dashboard asks for them. Screenshots are in this folder (1280×800, made by `npm run store:screenshots`).

## Name

KDP Research Assistant

## Summary (132 characters max)

Keyword scores, sales ranks and revenue estimates on Amazon UK and US book searches, for self-published authors.

(112 characters)

## Category

Productivity → Tools

## Language

English (United Kingdom)

## Description

Researching a book idea on Amazon means opening dozens of product pages, copying sales ranks into a spreadsheet and guessing what they mean. KDP Research Assistant does that work on the search page itself.

Search Amazon Books as you normally would. Above the results you get:

• An opportunity score out of 100, and a "Why?" breakdown showing where the points came from: demand, top-3 revenue, review wall, indie access, recent activity and sales spread.
• The median sales rank of the top results, average revenue and price, and how many titles match your keyword.
• A plain-language verdict and flags such as "Strong demand", "High review wall" or "New niche", each with an explanation.
• What it takes to match the top 3: the sales per day, and the sales rank to beat.

Under every book:

• Its Best Sellers Rank, with estimated sales per day and a tier from "Slow" to "Bestseller".
• Reviews, age and reviews per month, publisher type (indie or traditional), category and estimated monthly revenue.
• Colour cues that say why: hover any value to see the target it meets or misses.
• A menu to copy the ASIN, or open the product page, its price and rank history on Keepa, or more books by the author.

And to turn research into a listing:

• Keyword suggestions grouped as you type, with one-click save and copy.
• A sortable table of every book on the page, with a column picker and CSV export.
• Saved keywords with notes, score history and a trend line, so you can re-check a niche over time.
• A builder for KDP's seven keyword boxes, with character counts and copy-all.

Switch between Fiction, Non-Fiction and Low-Content: each uses its own thresholds, and you can tune every threshold and the royalty rate in Settings. Focus view hides sponsored results and clutter while you research.

Works on amazon.co.uk and amazon.com book and Kindle searches.

Sales and revenue figures are estimates from sales rank, not Amazon data.

Your data stays in your browser. There is no account, no server and no tracking. Saved keywords and settings are kept in Chrome's local extension storage, and the only sites the extension contacts are Amazon UK and US, to read public book details.

KDP Research Assistant is an independent tool. It is not made, endorsed or sponsored by Amazon or Kindle Direct Publishing.

## Single purpose (privacy tab)

Shows book-market research signals (sales rank, reviews, estimated sales and revenue, and a keyword opportunity score) on Amazon UK and US book search pages.

## Permission justifications (privacy tab)

| Permission | Justification |
|---|---|
| `storage` | Keeps the user's settings, saved keywords, keyword slots and a short-lived cache of book details in local extension storage. |
| `activeTab` | Lets the toolbar popup read the current tab's address, to say whether it is an Amazon book search. |
| Host: `www.amazon.co.uk`, `www.amazon.com` | Adds the analysis panel and book details to Amazon search pages, and reads public product pages for each book's sales rank, publisher and categories. |
| Host: `completion.amazon.co.uk`, `completion.amazon.com` | Fetches Amazon's own search suggestions for the keyword suggestions panel. |

Remote code: No. All code ships in the package.

## Data usage (privacy tab)

Data collected: none. The extension does not collect or transmit any user data; nothing leaves the browser except requests to Amazon pages the user is already browsing.

Certify all three: not sold to third parties; not used for unrelated purposes; not used for creditworthiness or lending.

Privacy policy URL: see `privacy-policy.md`, which needs a public address before submission.
