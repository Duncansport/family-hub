# Family Hub

A calm, touch-friendly family dashboard for a TV, tablet or spare monitor. It shows your Google Calendar, a grown-up's to-do list, the kids' chores with a points game, and a shared shopping list, all on one screen.

It runs entirely inside **your own Google account** using Google Apps Script. There's no server to rent, no subscription, and no outside login. Your calendar, lists and email stay with Google.

![The hub on a TV, with sample data](docs/hub.png)

## What's new in v1.1

- **Grocery spending can come in by itself.** Connect your bank or card through [SimpleFIN Bridge](https://beta-bridge.simplefin.org/) and grocery purchases land on the budget without anyone typing them in. The setup screen walks you through it in four steps (see [Connecting your cards](#connecting-your-cards-optional)).
- **Two other ways in:** purchase-alert emails (as before), or your own finance app if you run one ([feed format](#your-own-app)).
- **Every extra is optional, and off really means off.** Skip the points game and there are no scores or reward emails. Skip the budget, or leave card spending on "No thanks", and the hub never connects to a bank or card.
- The hub shows a small note under the budget only if the card connection has been failing for a day or more.
- Small safety fixes: the editor-only tools can't be run from a hub or kids' page, and the Sunday reset and morning emails can't run twice in a day.

Already on v1.0? See [Updating to a new version](#updating-to-a-new-version). Your settings carry over.

## What it does

- **Calendar:** today, tomorrow, and the rest of the week from your Google Calendar. You can add other calendars too, like a sports schedule or a shared family calendar. Events that mention a kid's name get that kid's color.
- **Three Google Tasks lists:** your list, the kids' chores, and a shopping list. Everyone keeps using the Google Tasks app on their phones; the hub stays in sync.
- **Tap to check off.** Big buttons made for a touch screen.
- **Kids' points game:** points for every chore and a bonus for clearing their list. When a kid reaches the goal (100 by default), you get an email so you can plan a surprise, and they start the next round.
- **Shopping list** with an **Add to list** button. Every Sunday, checked items clear and unchecked ones carry over.
- **Morning email** to each kid with their open chores (optional).
- **Calendar reminders:** give a kid's chore a due date and it lands on the calendar so their phone reminds them (optional).
- **Grocery budget** with a receipt keypad on the screen. Grocery purchases on your cards can come in by themselves through SimpleFIN, purchase-alert emails, or your own app (all optional).
- **Kids' phone view:** a QR code on the hub opens just the chore list on their phones. It works like an app once they add it to their home screen.
- **Easy on the eyes:** Linen, Sage and Evening themes, a warmth setting for nighttime, and an automatic switch to the dark theme after 8 PM.

| Setup screen | Kids' phone view |
|---|---|
| ![Setup screen](docs/setup.png) | ![Kids' phone view](docs/phone.png) |

## What you need

- A Google account (regular Gmail or Google Workspace) with Google Calendar and Google Tasks.
- Any screen with a web browser: a TV with a small PC, a tablet, an old laptop. A touch screen is nice but not required.
- About 15 minutes.

## Setup

### 1. Create the project

1. Go to [script.google.com](https://script.google.com) and click **New project**.
2. Click **Untitled project** at the top and name it **Family Hub**.

### 2. Add the four files

1. Click the **gear icon (Project Settings)** on the left. Tick **Show "appsscript.json" manifest file in editor**. While you're there, set **Time zone** to your own.
2. Go back to the **Editor** (the `< >` icon).
3. Open `appsscript.json`. Delete everything in it and paste in [`appsscript.json`](appsscript.json) from this repo. Change `"timeZone"` to yours if it isn't New York, for example `"America/Chicago"`, `"America/Los_Angeles"` or `"Europe/London"`.
4. Open `Code.gs`. Delete everything and paste in [`Code.gs`](Code.gs).
5. Click **+** next to Files, choose **HTML**, and name it exactly `Index` (no `.html`). Delete everything and paste in [`Index.html`](Index.html).
6. Do the same again for a second HTML file named exactly `Setup`, and paste in [`Setup.html`](Setup.html).
7. Press **Ctrl+S** (or **Cmd+S**) to save.

### 3. Run setup once

1. Make sure `Code.gs` is open. In the toolbar, open the dropdown next to **Run** and **Debug**, choose **setup**, and click **Run**.
2. Google asks for permission. Click **Review permissions**, pick your account, then **Advanced → Go to Family Hub (unsafe)** → **Allow**. It says "unsafe" only because this is your own script, not one from an app store. See [What the permissions are for](#what-the-permissions-are-for).

### 4. Turn it into a web page

1. Click **Deploy → New deployment**.
2. Click the gear next to **Select type** and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy**.
5. Back in the editor, choose **showLinks** in the dropdown and click **Run**. The log at the bottom shows your links:
   - **Hub link:** the full hub. Keep it private, because anyone with it can see your hub.
   - **Kids phone link:** only the chore list. This is what the QR code on the hub opens.
   - **Setup screen:** where you change settings later. It's also in the hub's gear menu.

> **"Anyone" not offered?** Some Google Workspace accounts block it. Choose **Anyone with Google account** instead. The kids then need to be signed in to Google on their phones to use their link.

### 5. Fill in the setup screen

Open the **hub link**. The first time, it shows the setup screen. Add your name, your kids, pick your three Google Tasks lists (or create new ones), choose any extra calendars, and click **Save**. Then click **Open my hub**.

### 6. Put it on your screen

Open the hub link in a browser and make it full screen (**F11** on Windows and most Chromebooks).

To open it automatically when a Windows PC starts:
1. Press **Win+R**, type `shell:startup`, and press Enter. A folder opens.
2. Right-click in the folder and choose **New → Shortcut**.
3. Paste this, with your hub link in place of `YOUR-LINK`:
   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk "YOUR-LINK"
   ```
4. Name it **Family Hub** and click **Finish**.
5. Set the PC to never sleep: **Settings → System → Power → Screen and sleep → Never**.

Press **Alt+F4** to close kiosk mode.

## Using it

**Giving chores to kids.** Start a task with a kid's name:

| You type in Google Tasks | Who it's for |
|---|---|
| `Ava: feed the cat` | Ava |
| `Ava & Ben: empty the dishwasher` | Ava and Ben (both get points) |
| `All: clean the garage` or just `Clean the garage` | Every kid |
| `Help Ben with his reading log` | Ben (his name is the only one in it) |

Give a chore a due date and (if reminders are on) it goes on your calendar, inviting the kid if you added their email.

**Points.** Each chore earns points (10 by default) and clearing your whole list earns a bonus (25). Unchecking a chore takes its points back. Points keep building until the goal; then you get an email and that kid starts over with any extra points. Change the numbers on the setup screen.

**Shopping.** Tap **Add to list** to add items from the screen. They show up in Google Tasks on everyone's phone right away. If the budget is on, tap **+ Receipt** to log a grocery trip. Every entry goes into a Google Sheet in your Drive called **Family Hub – Grocery Spending**, so you can fix or delete a line.

**Turning things off.** Everything beyond the calendar and the three lists is optional, on the setup screen:

| Turn off | What happens |
|---|---|
| Kids earn points | No points, no score boxes on the hub or the kids' page, no "time for a surprise" emails |
| Show a monthly grocery budget | No budget on the hub, no spending sheet, no connection to any bank or card |
| Card spending: **No thanks** | The budget stays, you log trips with **+ Receipt**, and nothing connects to a bank or card |
| Morning email / calendar reminders | Nothing is emailed or added to the calendar |

**Settings.** The gear button on your list card has the color theme, warmth, the automatic Evening switch, **Refresh now**, and **Hub setup**.

## Connecting your cards (optional)

Turn on **Show a monthly grocery budget** on the setup screen, then choose how purchases come in. You can change your mind any time.

### SimpleFIN (recommended)

[SimpleFIN Bridge](https://beta-bridge.simplefin.org/) is a small service that connects to most US banks and cards and shares your transactions, read-only, with apps you approve. It costs **$1.50 a month or $15 a year**, paid to SimpleFIN. The hub itself stays free. SimpleFIN can't move money, and the hub never sees your bank password.

![SimpleFIN steps on the setup screen](docs/simplefin.png)

The setup screen shows these same steps:

1. **Sign up.** Go to [beta-bridge.simplefin.org](https://beta-bridge.simplefin.org/) and click **Get started**.
2. **Connect your card or bank there.** In SimpleFIN, open **Financial Institutions**, click **New Connection** and sign in to your bank. You sign in on SimpleFIN's site, never on the hub.
3. **Make a code for the hub.** In SimpleFIN, open **My Account**, find **Apps**, click **New Connection**, name it **Family Hub**, click **Create Setup Token** and copy the long code.
4. **Paste the code** into the box on the setup screen and click **Connect**.

The hub then lists your cards and accounts. Tick the ones you buy groceries with, check the list of grocery store names, and click **Save**. **Check now** runs a check right away so you can see it working.

Good to know:
- **Each code works once.** If Connect says the code was already used, make a new one in SimpleFIN and paste that.
- **It isn't instant.** SimpleFIN refreshes about once a day and the hub checks 4 times a day, so a trip usually shows up the day after the purchase posts. Pending purchases are skipped until they post.
- **Refunds count too.** A refund from a grocery store lowers the month's total.
- **Only store names you list count.** A purchase is logged when its description contains one of the store names on the setup screen, such as `whole foods` or `costco`. Add your own stores there.
- **To stop:** click **Disconnect SimpleFIN** on the setup screen, then in SimpleFIN remove **Family Hub** under **Apps**.
- The connection link from SimpleFIN is stored in your Apps Script project's Script Properties. It is never sent to the hub screen, the setup screen or the kids' page.

### Purchase-alert emails

If your card emails you for every purchase, choose **Purchase emails** and type a Gmail search for those emails, such as `from:chase.com OR from:discover.com`. Turn on "email me for every purchase" in each card's app first. Some cards only send phone notifications, never emails; for those, use SimpleFIN. Checked once an hour.

### Your own app

If you run your own finance app, choose **My own app** and give the hub an https address and a key. Once an hour the hub calls:

```
GET https://your-app.example.com/your/path?since=2026-11-24
X-Hub-Key: <your key>
```

`since` is a week before the start of the current month. Your app answers with the grocery purchases since then:

```json
{
  "ok": true,
  "transactions": [
    { "id": "abc123", "date": "2026-12-02", "amount": 84.12, "store": "Whole Foods", "card": "Visa" }
  ]
}
```

- `id` must stay the same for the same purchase, so it's only logged once.
- `amount` is positive for a purchase and negative for a refund.
- `card` is optional; it's shown next to the store name.
- Answer `401` if the key is wrong, or `{ "ok": false, "error": "message" }` for anything else. The message shows up on the setup screen's **Check now**.

The key is stored in Script Properties and never shown again on the setup screen.

## Updating to a new version

1. Paste the new `Code.gs`, `Index.html` and `Setup.html` over the old ones in the Apps Script editor and save. (`appsscript.json` hasn't changed since v1.0.)
2. Choose **setup** in the dropdown and click **Run** once. v1.1 asks for one new permission, **Connect to an external service**, which SimpleFIN or your own app needs. Click through the same way as the first time.
3. Click **Deploy → Manage deployments**, click the pencil icon, choose **Version: New version**, and click **Deploy**.
4. Reload the hub page on your screen (**F5**).

Your links and settings stay the same. If you used purchase-alert emails in v1.0, they stay turned on. See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

**Prefer the command line?** The repo works with Google's [clasp](https://github.com/google/clasp) tool: `clasp create --type webapp --title "Family Hub" --rootDir .`, then `clasp push` and `clasp deploy`. Turn on the Apps Script API at [script.google.com/home/usersettings](https://script.google.com/home/usersettings) first.

## Handy extras

Run these from the dropdown in the Apps Script editor:

| Function | What it does |
|---|---|
| `showLinks` | Shows your hub, kids and setup links again |
| `showPoints` | Shows each kid's points and how many surprises they've earned |
| `resetPoints` | Starts everyone's points over |
| `testKidsEmail` | Sends today's morning emails right now |
| `testCardSync` | Checks card spending right now and says what it found |

## What the permissions are for

Google lists every permission the code could ever use. Here's what each one is for:

| Permission | Used for |
|---|---|
| Google Tasks | Reading and checking off your three lists, adding shopping items, the Sunday reset |
| Google Calendar | Showing your events; adding kids' due-date reminders (if turned on) |
| Send email as you | The kids' morning email and the "time for a surprise" email |
| Read your email | **Only** if you choose purchase-alert emails. It searches only for the emails you describe, and only looks at the last 3 days |
| Connect to an external service | **Only** if you choose SimpleFIN or your own app, to fetch grocery purchases from there |
| Google Sheets / Drive | The grocery spending sheet (only if the budget is on) |
| Run when you're not present | The Sunday reset, morning emails and points (scheduled tasks) |
| Your email address | Pre-filling "email me when a kid reaches the goal" |

Nothing is sent anywhere outside your Google account. The one exception is card spending: if you choose SimpleFIN or your own app, the hub asks that service for recent purchases. It sends nothing about your family. The hub's links contain long random keys, so only people you give a link to can open it. The kids' link can only see and check off the kids' chores; it can't see your calendar, your list, the budget or anyone's email address.

## Troubleshooting

- **The screen is blank or white.** Reload the whole page (F5). The hub refreshes its data every minute on its own and never needs to reload itself.
- **"Can't find the Google Tasks list."** A list was deleted or renamed in a way the hub lost track of. Open **Hub setup** from the gear menu and pick the list again.
- **A kid never gets the morning email.** School email accounts often block mail from outside the school. Use a personal address on the setup screen.
- **The Sunday reset or morning email happens at the wrong hour.** The project's time zone doesn't match yours. Fix it under **Project Settings → Time zone**, then open **Hub setup** and click **Save** once.
- **"Card sync is down" under the budget.** The card connection has failed for a day or more. Open **Hub setup** and click **Check now** to see why. If SimpleFIN says it no longer accepts the connection, click **Disconnect SimpleFIN** and connect again with a new code.
- **A grocery trip didn't show up.** Give it a day (see above). If it still isn't there, check that the card is ticked and that the store's name, as it appears on your statement, is in the store names list.
- **A change you made doesn't show up.** After pasting new code you need a new deployment version (see [Updating](#updating-to-a-new-version)), then a reload of the hub page.

## License

MIT: free to use, change and share. See [LICENSE](LICENSE).
