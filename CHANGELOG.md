# Changelog

## v1.1 (December 2026)

**New**
- Grocery purchases can come in by themselves through **SimpleFIN Bridge** (most US banks and cards). The setup screen walks you through it: sign up, connect your bank on SimpleFIN's site, make a code, paste it, tick your cards.
- **Your own app** option: the hub can read grocery purchases from any https address that returns them as JSON (format in the README).
- **Check now** button on the setup screen shows whether card spending is working.
- A small note under the budget on the hub when the card connection has been failing for a day or more.
- Notes on the setup screen say exactly what turning off the points game or the budget does.

**Changed**
- The setup screen's budget section is now its own section, with a four-way choice for card spending: No thanks, SimpleFIN, Purchase emails, My own app.
- Refunds from grocery stores lower the month's total.
- The spending sheet's fifth column is now called **Purchase ID**. It keeps each purchase from being logged twice.
- Purchase-alert emails now also skip declined purchases.

**Fixed**
- Editor-only tools (`resetPoints`, `testKidsEmail`, `testCardSync`) refuse to run when called from a hub or kids' page.
- The Sunday shopping reset and the morning kid emails can't run twice in one day.

**Updating from v1.0:** paste the three files, run `setup` once to approve the new "Connect to an external service" permission, and deploy a new version. Settings carry over; if purchase-alert emails were on, they stay on.

## v1.0 (November 2026)

First public release: calendar, three Google Tasks lists, kids' points game with a reward email, weekly shopping reset, kids' morning email, calendar reminders, grocery budget with a receipt keypad and purchase-alert emails, kids' phone view, themes and a setup screen.
