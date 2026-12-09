/**
 * FAMILY HUB
 * ------------------------------------------------------------------
 * A calm, touch-friendly family dashboard for a TV, tablet or spare monitor,
 * built on Google Calendar and Google Tasks.
 *
 * It runs entirely inside YOUR OWN Google account with Google Apps Script:
 * no servers, no subscriptions, no outside logins. Your calendar, lists and
 * email never leave Google.
 *
 * What it does
 *   • Calendar: today, tomorrow and the rest of the week (plus any extra calendars you pick)
 *   • Three Google Tasks lists: a parent's list, a kids' list, and a weekly shopping list
 *   • Kids' points game: points per task + a bonus for clearing their list; when a kid
 *     reaches the goal (default 100) you get an email so you can plan a surprise
 *   • Shopping list resets every Sunday: checked items clear, unchecked ones carry over
 *   • Daily morning email to each kid with their open tasks (optional)
 *   • Kids' tasks with a due date go on the calendar so their phones get reminders (optional)
 *   • Grocery budget with a receipt keypad; card purchases can come in by themselves
 *     (SimpleFIN bank connection, your own feed, or purchase-alert emails)
 *
 * Setup: see README.md. In short: paste the files into a new Apps Script project,
 * run setup(), deploy as a web app, run showLinks(), open the hub link and fill in
 * the setup screen. You should not need to edit this file.
 */

const PALETTE_KEYS = ['green', 'blue', 'orange', 'purple', 'rose', 'teal', 'gold', 'slate'];
const MAX_KIDS = 4;
const MAX_EXTRA_CALENDARS = 4;
const SCHOOL_RE = /\bschool\b|no school|early release|half day|teacher|parent conference/i;

function defaultSettings_() {
  return {
    title: 'Family Hub',
    parent: { name: 'Mom', color: 'green' },
    titles: { parent: '', kids: 'Kids' },          // card titles ('' = "<parent name>'s list")
    lists: { parent: '', kids: '', shop: '' },     // Google Tasks list IDs
    shopBaseName: '',                              // shopping list name without the weekly date
    kids: [],                                      // [{ id:'k1', name:'Ava', email:'', color:'blue' }]
    kidSeq: 0,                                     // highest kid id ever used (ids are never reused)
    calendars: [],                                 // extra calendars: [{ id, tag:'x1', label, color, strip, hideLocation }]
    schoolTag: true,                               // color school events from your main calendar
    points: { enabled: true, perTask: 10, clearBonus: 25, goal: 100, rewardEmail: '' },
    dailyEmail: { enabled: true, hour: 7 },
    reminders: { enabled: true },
    shopping: { weeklyReset: true },
    budget: {
      enabled: false, monthly: 1000,
      cards: { source: 'off', accounts: [], feedUrl: '' },   // source: off | simplefin | feed | email
      alertQuery: '',                                       // for purchase-alert emails
      storeWords: 'grocery, supermarket, whole foods, trader joe, costco, aldi, kroger, safeway, publix, wegmans, food lion, hannaford, market basket, stop & shop, instacart'
    }
  };
}

/* ============================================================
 * SETTINGS
 * ============================================================ */

function getSettings_() {
  const raw = PropertiesService.getScriptProperties().getProperty('SETTINGS');
  if (!raw) return null;
  const s = merge_(defaultSettings_(), JSON.parse(raw));
  if (s.budget.cardAlerts && s.budget.cards.source === 'off') s.budget.cards.source = 'email';   // from v1.0
  delete s.budget.cardAlerts;
  return s;
}

function merge_(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? [] : Object.assign({}, base);
  Object.keys(over).forEach(k => {
    const b = base ? base[k] : undefined;
    out[k] = (b && typeof b === 'object' && !Array.isArray(b)) ? merge_(b, over[k]) : over[k];
  });
  return out;
}

function tz_() { return Session.getScriptTimeZone(); }

function parentListTitle_(s) { return (s.titles.parent || '').trim() || (s.parent.name + "'s list"); }

/* ============================================================
 * WEB APP
 * ============================================================ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  const props = PropertiesService.getScriptProperties();
  const hubKey = props.getProperty('HUB_KEY');
  const kidsKey = props.getProperty('KIDS_KEY');
  const page = msg => HtmlService.createHtmlOutput(
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<div style="font-family:system-ui,sans-serif;padding:48px 24px;font-size:20px;line-height:1.5;color:#444;max-width:640px">' + msg + '</div>')
    .setTitle('Family Hub');

  if (!hubKey) return page('This hub isn\'t set up yet. In the Apps Script editor, run <b>setup</b>, then <b>showLinks</b>.');

  let mode = null;
  if (p.k === hubKey) mode = p.view === 'kids' ? 'kids' : (p.view === 'setup' ? 'setup' : 'hub');
  else if (kidsKey && p.k === kidsKey) mode = 'kids';
  if (!mode) return page('This link is missing its key. In the Apps Script editor, run <b>showLinks</b> to get the right link.');

  const s = getSettings_();
  if (!s && mode === 'hub') mode = 'setup';
  if (!s && mode === 'kids') return page('Almost ready. A grown-up still needs to finish the setup screen.');

  const base = ScriptApp.getService().getUrl();
  const t = HtmlService.createTemplateFromFile(mode === 'setup' ? 'Setup' : 'Index');
  t.mode = mode;
  t.key = p.k;
  t.kidsUrl = base + '?k=' + kidsKey;
  t.hubUrl = mode === 'kids' ? '' : base + '?k=' + hubKey;   // never put the grown-up link in the kids' page
  const title = s ? s.title : 'Family Hub';
  return t.evaluate()
    .setTitle(mode === 'kids' ? (s.titles.kids || 'Kids') : (mode === 'setup' ? 'Family Hub setup' : title))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1' + (mode === 'hub' ? ', maximum-scale=1' : ''))
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Checks the key the page sends. Returns 'hub' or 'kids'. */
function auth_(key) {
  const props = PropertiesService.getScriptProperties();
  if (key && key === props.getProperty('HUB_KEY')) return 'hub';
  if (key && key === props.getProperty('KIDS_KEY')) return 'kids';
  throw new Error('Not authorized');
}

/** What the screen needs to draw names and colors. No email addresses go to the screen. */
function clientConfig_(s) {
  return {
    title: s.title,
    parent: { name: s.parent.name, color: s.parent.color },
    titles: { parent: parentListTitle_(s), kids: s.titles.kids || 'Kids' },
    kids: s.kids.map(k => ({ id: k.id, name: k.name, color: k.color })),
    calendars: s.calendars.map(c => ({ tag: c.tag, label: c.label, color: c.color })),
    schoolTag: !!s.schoolTag,
    points: { enabled: !!s.points.enabled, perTask: s.points.perTask, clearBonus: s.points.clearBonus, goal: s.points.goal },
    budget: !!s.budget.enabled,
    weeklyReset: !!s.shopping.weeklyReset
  };
}

/** Everything the screen needs, in one call. */
function getHubData(key) {
  const mode = auth_(key);
  const s = getSettings_();
  if (!s) throw new Error('Not set up yet');
  const L = lists_(s);
  const weekStart = startOfWeek_().getTime();
  const kidsAll = L.kids ? allTasks_(L.kids.id) : [];

  const out = {
    mode: mode,
    cfg: clientConfig_(s),
    now: Date.now(),
    points: s.points.enabled ? updatePoints_(kidsAll, s) : null,
    kids: kidsFromAll_(kidsAll, weekStart, s),
    missingLists: L.missing
  };
  if (mode === 'kids') return out;

  out.events = getEvents_(s);
  out.parent = L.parent ? simpleTasks_(L.parent.id, startOfDay_(new Date()).getTime()) : [];
  out.shop = L.shop ? shopTasks_(L.shop.id, weekStart) : [];
  out.shopTitle = L.shop ? L.shop.title : '';
  out.budget = s.budget.enabled ? budgetSummary_(s) : null;
  return out;
}

/** Check or uncheck a task. The kids' link can only change the kids' list. */
function toggleTask(key, listKey, taskId, done) {
  const mode = auth_(key);
  if (mode === 'kids' && listKey !== 'kids') throw new Error('Not allowed');
  const s = getSettings_();
  if (['parent', 'kids', 'shop'].indexOf(listKey) < 0) throw new Error('Unknown list');
  const L = lists_(s)[listKey];
  if (!L) throw new Error('List not found');
  const patch = done ? { status: 'completed' } : { status: 'needsAction', completed: null };
  Tasks.Tasks.patch(patch, L.id, taskId);
  return getHubData(key);
}

/** "+ Add to list" on the hub: adds an item to the shopping list (shows on phones too). */
function addShopItem(key, text) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  const title = String(text || '').trim().slice(0, 200);
  if (!title) throw new Error('Empty item');
  const L = lists_(getSettings_()).shop;
  if (!L) throw new Error('Shopping list not found');
  const t = Tasks.Tasks.insert({ title: title }, L.id);
  return { id: t.id, text: String(t.title || title).trim(), done: false, carried: false };
}

/** Receipt keypad on the hub. */
function addReceipt(key, amount, note) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  const s = getSettings_();
  const n = Math.round(parseFloat(amount) * 100) / 100;
  if (!(n > 0 && n < 5000)) throw new Error('Amount looks wrong');
  budgetSheet_().appendRow([new Date(), n, note || 'Receipt', 'Hub receipt', '']);
  return budgetSummary_(s);
}

/* ============================================================
 * SETUP SCREEN
 * ============================================================ */

/** Data for the setup screen: current settings, your task lists and your calendars. */
function getSetupData(key) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  const lists = [];
  let pageToken;
  do {
    const r = Tasks.Tasklists.list({ maxResults: 100, pageToken: pageToken });
    (r.items || []).forEach(l => lists.push({ id: l.id, title: l.title }));
    pageToken = r.nextPageToken;
  } while (pageToken);

  const primary = CalendarApp.getDefaultCalendar();
  const calendars = CalendarApp.getAllCalendars()
    .filter(c => c.getId() !== primary.getId())
    .map(c => ({ id: c.getId(), name: c.getName() }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const existing = getSettings_();
  const props = PropertiesService.getScriptProperties();
  let me = '';
  try { me = Session.getEffectiveUser().getEmail(); } catch (err) { me = ''; }
  return {
    configured: !!existing,
    settings: existing || defaultSettings_(),
    taskLists: lists,
    calendars: calendars,
    primaryName: primary.getName(),
    palette: PALETTE_KEYS,
    myEmail: me,
    timezone: { script: tz_(), calendar: primary.getTimeZone() },
    cards: {
      simplefinConnected: !!props.getProperty('SIMPLEFIN_ACCESS'),
      simplefinAccounts: JSON.parse(props.getProperty('SIMPLEFIN_ACCOUNTS') || '[]'),
      hasFeedKey: !!props.getProperty('FEED_KEY')
    }
  };
}

/** Saves the setup screen, creates any new task lists, and schedules the automations. */
function saveSettings(key, input) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  const prev = getSettings_() || defaultSettings_();
  const s = defaultSettings_();
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 80);
  const color = (v, d) => PALETTE_KEYS.indexOf(v) >= 0 ? v : d;
  const num = (v, d, lo, hi) => { const n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : d; };
  const email = v => { const e = str(v, 120); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; };

  s.title = str(input.title, 40) || 'Family Hub';
  s.parent = { name: str(input.parent && input.parent.name, 24) || 'Mom', color: color(input.parent && input.parent.color, 'green') };
  s.titles = { parent: str(input.titles && input.titles.parent, 40), kids: str(input.titles && input.titles.kids, 40) || 'Kids' };

  // Kids: keep each kid's id so their points stay with them
  const kidsIn = (input.kids || []).filter(k => str(k.name, 24)).slice(0, MAX_KIDS);
  if (!kidsIn.length) throw new Error('Add at least one kid.');
  // New kids always get a brand-new id, so nobody inherits a removed kid's points
  let seq = prev.kidSeq || 0;
  (prev.kids || []).concat(kidsIn).forEach(k => { const m = /^k(\d+)$/.exec(k.id || ''); if (m) seq = Math.max(seq, +m[1]); });
  const seen = {};
  s.kids = kidsIn.map((k, i) => {
    let id = /^k\d+$/.test(k.id || '') && !seen[k.id] ? k.id : null;
    if (!id) id = 'k' + (++seq);
    seen[id] = true;
    return { id: id, name: str(k.name, 24), email: email(k.email), color: color(k.color, ['blue', 'orange', 'teal', 'rose'][i]) };
  });
  s.kidSeq = seq;
  const names = s.kids.map(k => k.name.toLowerCase());
  if (names.some((n, i) => names.indexOf(n) !== i)) throw new Error('Each kid needs a different name.');

  // Task lists: pick an existing one, or create a new one by name
  const lists = {};
  ['parent', 'kids', 'shop'].forEach(k => {
    const v = (input.lists || {})[k] || {};
    if (v.create) {
      const name = str(v.create, 60);
      if (!name) throw new Error('Give the new list a name.');
      lists[k] = Tasks.Tasklists.insert({ title: name }).id;
    } else if (v.id) {
      lists[k] = String(v.id);
    } else {
      throw new Error('Pick a Google Tasks list for each card.');
    }
  });
  s.lists = lists;
  try {
    const shopTitle = Tasks.Tasklists.get(lists.shop).title || '';
    s.shopBaseName = shopTitle.replace(/\s*·\s*Week of .*$/i, '').trim() || 'Shopping';
  } catch (err) { s.shopBaseName = 'Shopping'; }

  // Extra calendars
  const tagsUsed = {};
  s.calendars = (input.calendars || []).filter(c => c && c.id).slice(0, MAX_EXTRA_CALENDARS).map((c, i) => {
    let tag = /^x\d+$/.test(c.tag || '') && !tagsUsed[c.tag] ? c.tag : 'x' + (i + 1);
    while (tagsUsed[tag]) tag = 'x' + (Number(tag.slice(1)) + 1);
    tagsUsed[tag] = true;
    return { id: String(c.id), tag: tag, label: str(c.label, 20) || 'Calendar', color: color(c.color, 'gold'),
             strip: str(c.strip, 60), hideLocation: !!c.hideLocation };
  });
  s.schoolTag = input.schoolTag !== false;

  const pt = input.points || {};
  s.points = { enabled: pt.enabled !== false, perTask: num(pt.perTask, 10, 1, 100), clearBonus: num(pt.clearBonus, 25, 0, 500),
               goal: num(pt.goal, 100, 10, 10000), rewardEmail: email(pt.rewardEmail) };
  const de = input.dailyEmail || {};
  s.dailyEmail = { enabled: !!de.enabled, hour: num(de.hour, 7, 0, 23) };
  s.reminders = { enabled: !!(input.reminders && input.reminders.enabled) };
  s.shopping = { weeklyReset: !(input.shopping && input.shopping.weeklyReset === false) };
  const b = input.budget || {};
  const c = b.cards || {};
  const source = ['off', 'simplefin', 'feed', 'email'].indexOf(c.source) >= 0 ? c.source : 'off';
  const feedUrl = str(c.feedUrl, 500);
  if (source === 'feed' && !/^https:\/\//.test(feedUrl)) throw new Error('Your feed address must start with https://');
  s.budget = { enabled: !!b.enabled, monthly: num(b.monthly, 1000, 1, 1000000),
               cards: { source: source, accounts: (c.accounts || []).map(String).slice(0, 50), feedUrl: feedUrl },
               alertQuery: str(b.alertQuery, 300), storeWords: str(b.storeWords, 600) || prev.budget.storeWords };
  if (typeof b.feedKey === 'string' && b.feedKey.trim()) PropertiesService.getScriptProperties().setProperty('FEED_KEY', b.feedKey.trim().slice(0, 300));

  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(s));
  CacheService.getScriptCache().remove('lists');
  if (s.budget.enabled) budgetSheet_();
  installTriggers_(s);
  return { ok: true };
}

/* ============================================================
 * GOOGLE TASKS
 * ============================================================ */

/** The three lists from settings, checked to still exist. */
function lists_(s) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('lists');
  if (cached) return JSON.parse(cached);
  const out = { missing: [] };
  const label = { parent: parentListTitle_(s), kids: s.titles.kids || 'Kids', shop: 'Shopping' };
  ['parent', 'kids', 'shop'].forEach(k => {
    const id = s.lists[k];
    try {
      const l = id ? Tasks.Tasklists.get(id) : null;
      if (l) out[k] = { id: l.id, title: l.title };
      else out.missing.push(label[k]);
    } catch (err) { out.missing.push(label[k]); }
  });
  cache.put('lists', JSON.stringify(out), 600);
  return out;
}

function allTasks_(listId) {
  const out = [];
  let pageToken;
  do {
    // showHidden is needed to see tasks checked off in the phone app
    const r = Tasks.Tasks.list(listId, { showCompleted: true, showHidden: true, maxResults: 100, pageToken: pageToken });
    (r.items || []).forEach(t => { if (t.title && t.title.trim()) out.push(t); });
    pageToken = r.nextPageToken;
  } while (pageToken);
  out.sort((a, b) => String(a.position).localeCompare(String(b.position)));
  return out;
}

function doneAt_(t) {
  return (t.status === 'completed' && t.completed) ? new Date(t.completed).getTime() : 0;
}

/** Parent's list: open tasks, plus ones checked off today. */
function simpleTasks_(listId, since) {
  return allTasks_(listId)
    .filter(t => t.status !== 'completed' || doneAt_(t) >= since)
    .map(t => ({ id: t.id, text: t.title.trim(), done: t.status === 'completed', due: dueStr_(t) }));
}

/** Kids' list: open tasks, plus ones checked off this week. */
function kidsFromAll_(all, weekStart, s) {
  return all
    .filter(t => t.status !== 'completed' || doneAt_(t) >= weekStart)
    .map(t => {
      const w = whoOf_(t.title, s.kids);
      return { id: t.id, text: w.text, who: w.who, done: t.status === 'completed', doneAt: doneAt_(t), due: dueStr_(t) };
    });
}

/** Shopping: open items, plus ones checked off this week. */
function shopTasks_(listId, weekStart) {
  const carried = JSON.parse(PropertiesService.getScriptProperties().getProperty('CARRIED_IDS') || '[]');
  return allTasks_(listId)
    .filter(t => t.status !== 'completed' || doneAt_(t) >= weekStart)
    .map(t => ({ id: t.id, text: t.title.trim(), done: t.status === 'completed', carried: carried.indexOf(t.id) >= 0 }));
}

/* ---------- Who is a task or event for? ---------- */

const WORD_ = 'a-z0-9\\u00C0-\\u024F';
function escRe_(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function nameRe_(name, flags) {
  return new RegExp('(^|[^' + WORD_ + '])' + escRe_(String(name).toLowerCase()) + '(?=$|[^' + WORD_ + '])', flags || '');
}

/**
 * "Ava: rake leaves"        -> Ava's task, text "rake leaves"
 * "Ava & Ben: dishes"       -> shared by Ava and Ben
 * "All: clean the garage"   -> shared task (also "Everyone:", "Kids:", "Both:")
 * "Help Ben with homework"  -> Ben's task (only one name mentioned)
 * "Take out trash"          -> shared task (no name)
 */
function whoOf_(title, kids) {
  const raw = String(title).trim();
  const low = raw.toLowerCase();
  const pre = raw.match(/^\s*([^:\-–—]{1,60}?)\s*[:\-–—]\s*(.+)$/);
  if (pre) {
    const head = pre[1].toLowerCase().trim();
    if (/^(all|everyone|everybody|kids|both)$/.test(head)) return { who: 'all', text: pre[2] };
    const inHead = kids.filter(k => nameRe_(k.name).test(head));
    if (inHead.length) {
      let rest = head;
      inHead.forEach(k => { rest = rest.replace(nameRe_(k.name, 'g'), '$1 '); });
      if (!rest.replace(/&|\+|,|\/|\band\b/g, ' ').trim()) {
        const who = inHead.length === kids.length ? 'all' : inHead.map(k => k.id).join(',');
        return { who: who, text: pre[2] };
      }
    }
  }
  const named = kids.filter(k => nameRe_(k.name).test(low));
  if (named.length === 1) return { who: named[0].id, text: raw };
  return { who: 'all', text: raw };
}

/** 'all' -> every kid's id; 'k1,k3' -> ['k1','k3']; 'k2' -> ['k2'] */
function kidsOf_(who, s) {
  if (who === 'all') return s.kids.map(k => k.id);
  return String(who).split(',').filter(id => s.kids.some(k => k.id === id));
}

function dueStr_(t) {
  return t.due ? String(t.due).slice(0, 10) : '';   // 'YYYY-MM-DD'
}

/* ============================================================
 * CALENDAR
 * ============================================================ */

function getEvents_(s) {
  const start = startOfDay_(new Date());
  const end = new Date(start);
  end.setDate(end.getDate() + 7);

  const out = eventsFrom_(CalendarApp.getDefaultCalendar(), start, end, null, s);
  s.calendars.forEach(c => {
    let cal = null;
    try { cal = CalendarApp.getCalendarById(c.id); } catch (err) { cal = null; }
    if (cal) out.push.apply(out, eventsFrom_(cal, start, end, c, s));
  });
  return out.sort((a, b) => (b.allDay - a.allDay) || (a.start - b.start));
}

/** Events from one calendar. Extra calendars color every event with that calendar's tag. */
function eventsFrom_(cal, start, end, extra, s) {
  return cal.getEvents(start, end)
    .filter(ev => {
      try { return ev.getMyStatus() !== CalendarApp.GuestStatus.NO; } catch (err) { return true; }
    })
    .map(ev => {
      let title = ev.getTitle() || '(No title)';
      let where = ev.getLocation() || '';
      let who;
      if (extra) {
        if (extra.strip) {
          const cut = title.toLowerCase().indexOf(extra.strip.toLowerCase());
          if (cut >= 0) title = (title.slice(0, cut) + title.slice(cut + extra.strip.length)).replace(/^[\s\-–—:·]+|[\s\-–—:·]+$/g, '') || title;
        }
        if (extra.hideLocation) where = '';
        who = extra.tag;
      } else {
        const named = s.kids.filter(k => nameRe_(k.name).test(title.toLowerCase()));
        if (named.length === 1) who = named[0].id;
        else if (named.length > 1) who = 'all';
        else if (s.schoolTag && SCHOOL_RE.test(title)) who = 'school';
        else who = 'parent';
      }
      return {
        title: title,
        allDay: ev.isAllDayEvent(),
        start: (ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime()).getTime(),
        end: (ev.isAllDayEvent() ? ev.getAllDayEndDate() : ev.getEndTime()).getTime(),
        where: where,
        who: who
      };
    });
}

/**
 * Every 15 minutes: keeps points counting even when the screen is off, and (if turned on)
 * puts kids' tasks with a due date on your calendar so their phones get a reminder.
 */
function syncKidReminders() {
  const s = getSettings_();
  if (!s) return;
  const L = lists_(s).kids;
  if (!L) return;
  const all = allTasks_(L.id);
  if (s.points.enabled) updatePoints_(all, s);
  if (!s.reminders.enabled) return;

  const props = PropertiesService.getScriptProperties();
  const map = JSON.parse(props.getProperty('TASK_EVENTS') || '{}');
  const cal = CalendarApp.getDefaultCalendar();
  const seen = {};

  all.forEach(t => {
    if (t.status === 'completed' || !t.due) return;
    const w = whoOf_(t.title, s.kids);
    const ids = kidsOf_(w.who, s);
    const kids = s.kids.filter(k => ids.indexOf(k.id) >= 0);
    const names = kids.map(k => k.name).join(' & ');
    const emails = kids.map(k => k.email).filter(Boolean).join(',');
    const title = names + ': ' + w.text;
    const d = String(t.due).slice(0, 10).split('-');
    const day = new Date(+d[0], +d[1] - 1, +d[2]);
    seen[t.id] = true;

    const existing = map[t.id] ? safeEvent_(cal, map[t.id].eventId) : null;
    if (existing && map[t.id].title === title && map[t.id].day === dueStr_(t)) return;
    if (existing) existing.deleteEvent();

    const opts = { description: 'From the ' + s.title + ' task list. Check it off on the hub or your phone.' };
    if (emails) { opts.guests = emails; opts.sendInvites = true; }
    const ev = cal.createAllDayEvent(title, day, opts);
    map[t.id] = { eventId: ev.getId(), title: title, day: dueStr_(t) };
  });

  // Remove events for tasks that are done or gone
  Object.keys(map).forEach(id => {
    if (seen[id]) return;
    const ev = safeEvent_(cal, map[id].eventId);
    if (ev) ev.deleteEvent();
    delete map[id];
  });
  props.setProperty('TASK_EVENTS', JSON.stringify(map));
}

function safeEvent_(cal, id) {
  try { return cal.getEventById(id); } catch (err) { return null; }
}

/* ============================================================
 * SUNDAY RESET + DAILY EMAIL
 * ============================================================ */

/** Sunday just after midnight: carry over unchecked items, clear checked ones, put the week's date on the list. */
function weeklyReset() {
  const s = getSettings_();
  if (!s || !s.shopping.weeklyReset) return;
  if (!onceToday_('LAST_RESET', true)) return;   // Sundays only, once
  const L = lists_(s).shop;
  if (!L) return;
  const open = allTasks_(L.id).filter(t => t.status !== 'completed').map(t => t.id);
  PropertiesService.getScriptProperties().setProperty('CARRIED_IDS', JSON.stringify(open));
  Tasks.Tasks.clear(L.id);
  const label = Utilities.formatDate(new Date(), tz_(), 'MMM d');
  Tasks.Tasklists.patch({ title: (s.shopBaseName || 'Shopping') + ' · Week of ' + label }, L.id);
  CacheService.getScriptCache().remove('lists');
}

/** Each morning: every kid with an email address gets their open tasks (skipped if they have none). */
function dailyKidsEmail(force) {
  const s = getSettings_();
  if (!s || !s.dailyEmail.enabled) return;
  if (force !== true && !onceToday_('LAST_KIDS_EMAIL', false)) return;
  const L = lists_(s).kids;
  if (!L) return;
  const all = allTasks_(L.id);
  const points = s.points.enabled ? updatePoints_(all, s) : null;
  const tasks = kidsFromAll_(all, startOfWeek_().getTime(), s);
  const kidsUrl = ScriptApp.getService().getUrl() + '?k=' + PropertiesService.getScriptProperties().getProperty('KIDS_KEY');
  const today = Utilities.formatDate(new Date(), tz_(), 'EEEE, MMMM d');

  s.kids.forEach(kid => {
    if (!kid.email) return;
    const open = tasks.filter(t => kidsOf_(t.who, s).indexOf(kid.id) >= 0 && !t.done);
    if (!open.length) return;
    const ptsLine = points && points[kid.id]
      ? ' · You have ' + points[kid.id].pts + ' of ' + s.points.goal + ' points toward your next surprise.' : '';
    const rows = open.map(t =>
      '<li style="margin:0 0 10px">' + esc_(t.text) +
      (t.due ? ' <span style="color:#8A847A">(due ' + esc_(prettyDay_(t.due)) + ')</span>' : '') +
      (kidsOf_(t.who, s).length > 1 ? ' <span style="color:#8A847A">(shared)</span>' : '') + '</li>'
    ).join('');
    const html =
      '<div style="font-family:Arial,sans-serif;font-size:16px;color:#3A3631;max-width:520px">' +
      '<p style="font-size:20px;margin:0 0 6px"><b>Good morning, ' + esc_(kid.name) + '!</b></p>' +
      '<p style="margin:0 0 16px;color:#6B655B">' + today + ptsLine + '</p>' +
      '<ul style="padding-left:20px;margin:0 0 20px">' + rows + '</ul>' +
      '<p><a href="' + kidsUrl + '" style="color:#284E8E;font-weight:bold">Open your list and check things off</a></p>' +
      '</div>';
    MailApp.sendEmail({
      to: kid.email,
      subject: kid.name + "'s tasks for " + today + ' (' + open.length + ')',
      htmlBody: html,
      name: s.title
    });
  });
}

/* ============================================================
 * POINTS
 * Points build up until the goal (default 100). Then you get an email so you can
 * plan a surprise, and that kid's extra points carry into the next round.
 * ============================================================ */

/**
 * Looks at the kids' list and updates each kid's points:
 *   + perTask for each task checked off (shared tasks count for every kid)
 *   - perTask if a task gets unchecked again
 *   + clearBonus once a kid has cleared every task on their list (taken back if a task is unchecked)
 * Safe to call often: each task is only ever counted once.
 */
function updatePoints_(all, s) {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return pointsSummary_(JSON.parse(props.getProperty('POINTS') || 'null'), s);

  const earned = [];
  let st;
  try {
    st = JSON.parse(props.getProperty('POINTS') || 'null');
    const now = Date.now();
    const kids = s.kids.map(k => k.id);
    const firstRun = !st;
    // First run: this week's checked-off tasks count, older ones don't.
    if (!st) st = { since: startOfWeek_().getTime(), bank: {}, rewards: {}, lastReward: {}, bonus: {}, armedAt: {}, awarded: {} };
    kids.forEach(k => { st.bank[k] = st.bank[k] || 0; st.rewards[k] = st.rewards[k] || 0; });

    const P = s.points.perTask, B = s.points.clearBonus;
    const add = (k, n) => { st.bank[k] = Math.max(0, (st.bank[k] || 0) + n); };
    const open = {};
    kids.forEach(k => { open[k] = 0; });

    all.forEach(t => {
      const ks = kidsOf_(whoOf_(t.title, s.kids).who, s);
      const done = t.status === 'completed';
      if (!done) ks.forEach(k => { open[k]++; });
      const a = st.awarded[t.id];
      if (done && !a && doneAt_(t) >= st.since) {
        ks.forEach(k => add(k, P));
        st.awarded[t.id] = { w: ks, p: P, at: doneAt_(t) };
      } else if (!done && a) {
        a.w.forEach(k => {
          add(k, -(a.p || P));
          if (st.bonus[k] === 'used') { add(k, -B); st.bonus[k] = 'armed'; st.armedAt[k] = now; }
        });
        delete st.awarded[t.id];
      }
    });

    // Clear-your-list bonus: only after checking off at least one task since the list last had open items
    kids.forEach(k => {
      if (open[k] > 0) {
        if (st.bonus[k] !== 'armed') { st.bonus[k] = 'armed'; st.armedAt[k] = now; }
      } else if (st.bonus[k] === 'armed' && !firstRun) {
        const didSome = Object.keys(st.awarded).some(id => st.awarded[id].w.indexOf(k) >= 0 && st.awarded[id].at >= (st.armedAt[k] || 0));
        if (didSome) { add(k, B); st.bonus[k] = 'used'; }
      }
    });

    // Reached the goal: email you, start the next round
    kids.forEach(k => {
      while (st.bank[k] >= s.points.goal) {
        st.bank[k] -= s.points.goal;
        st.rewards[k]++;
        st.lastReward[k] = now;
        earned.push(k);
      }
    });

    // Keep the record small: forget tasks finished more than 2 weeks ago
    const cutoff = now - 14 * 864e5;
    Object.keys(st.awarded).forEach(id => { if (st.awarded[id].at < cutoff) delete st.awarded[id]; });
    if (st.since < cutoff) st.since = cutoff;

    props.setProperty('POINTS', JSON.stringify(st));
  } finally {
    lock.releaseLock();
  }
  earned.forEach(k => {
    try { sendRewardEmail_(k, st, s); } catch (err) { console.error('Reward email failed: ' + err); }
  });
  return pointsSummary_(st, s);
}

function pointsSummary_(st, s) {
  const out = {};
  s.kids.forEach(kid => {
    const k = kid.id;
    const last = st && st.lastReward ? st.lastReward[k] : 0;
    out[k] = {
      pts: st ? (st.bank[k] || 0) : 0,
      goal: s.points.goal,
      rewards: st ? (st.rewards[k] || 0) : 0,
      justEarned: !!(last && Date.now() - last < 24 * 36e5)   // shows "Surprise earned!" for a day
    };
  });
  return out;
}

function sendRewardEmail_(k, st, s) {
  const kid = s.kids.filter(x => x.id === k)[0];
  if (!kid) return;
  const to = s.points.rewardEmail || Session.getEffectiveUser().getEmail();
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:16px;color:#3A3631;max-width:520px">' +
    '<p style="font-size:22px;margin:0 0 10px"><b>' + esc_(kid.name) + ' just reached ' + s.points.goal + ' points!</b></p>' +
    '<p style="margin:0 0 10px">Time to plan a surprise. This is ' + esc_(kid.name) + "'s surprise #" + st.rewards[k] + '.</p>' +
    '<p style="margin:0;color:#6B655B">' + esc_(kid.name) + ' starts the next round with ' + (st.bank[k] || 0) + ' points.</p>' +
    '</div>';
  MailApp.sendEmail({
    to: to,
    subject: kid.name + ' earned ' + s.points.goal + ' points: time for a surprise!',
    htmlBody: html,
    name: s.title
  });
}

/** Run from the editor to see where the points stand. */
function showPoints() {
  const s = getSettings_();
  if (!s) { Logger.log('Finish the setup screen first.'); return; }
  const sum = pointsSummary_(JSON.parse(PropertiesService.getScriptProperties().getProperty('POINTS') || 'null'), s);
  s.kids.forEach(k => Logger.log(k.name + ': ' + sum[k.id].pts + ' / ' + sum[k.id].goal + '  (surprises so far: ' + sum[k.id].rewards + ')'));
}

/** Run from the editor to start everyone's points over at zero. */
function resetPoints() {
  ownerOnly_();
  PropertiesService.getScriptProperties().deleteProperty('POINTS');
  Logger.log('Points reset. They start counting again from this week.');
}

/* ============================================================
 * GROCERY BUDGET (optional)
 * ============================================================ */

/** Spending log lives in a Google Sheet in your Drive, so you can fix or delete any line. */
function budgetSheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  let ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('Family Hub – Grocery Spending');
    const sh = ss.getSheets()[0];
    sh.setName('Spending');
    sh.appendRow(['Date', 'Amount', 'Store / note', 'Source', 'Purchase ID']);
    sh.setFrozenRows(1);
    sh.getRange('B:B').setNumberFormat('$#,##0.00');
    props.setProperty('SHEET_ID', ss.getId());
  }
  return ss.getSheetByName('Spending') || ss.getSheets()[0];
}

function budgetSummary_(s) {
  const sh = budgetSheet_();
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const weeks = new Array(Math.ceil(daysInMonth / 7)).fill(0);
  let spent = 0;

  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => {
      const d = r[0] instanceof Date ? r[0] : new Date(r[0]);
      const amt = parseFloat(r[1]);
      if (isNaN(d) || isNaN(amt) || d.getFullYear() !== y || d.getMonth() !== m) return;
      spent += amt;
      weeks[Math.min(weeks.length - 1, Math.floor((d.getDate() - 1) / 7))] += amt;
    });
  }
  const monthly = s.budget.monthly;
  const expected = monthly * now.getDate() / daysInMonth;
  return {
    month: Utilities.formatDate(now, tz_(), 'MMMM'),
    budget: monthly,
    spent: Math.round(spent * 100) / 100,
    weeks: weeks.map(v => Math.round(v * 100) / 100),
    weekPace: Math.round(monthly * 7 / daysInMonth),
    onPace: spent <= expected,
    cardSync: cardSyncStatus_(s)
  };
}

/* ============================================================
 * CARD SPENDING (optional): grocery purchases come in by themselves
 *
 * Three ways, picked on the setup screen:
 *   simplefin  SimpleFIN Bridge (simplefin.org) connects to your bank or card and the hub
 *              reads the posted purchases 4 times a day. SimpleFIN asks apps to stay under
 *              24 requests a day, and its data refreshes about once a day.
 *   feed       Your own app: a URL that returns grocery purchases as JSON (see README).
 *   email      Purchase-alert emails from your card, read from Gmail every hour.
 *
 * Private things (the SimpleFIN access link, your feed key) are kept in this project's
 * Script Properties. They are never sent to the hub screen or the setup screen.
 * ============================================================ */

const SIMPLEFIN_EVERY_HOURS = 6;     // 4 checks a day
const CARD_ALERT_AFTER_HOURS = { simplefin: 26, feed: 12, email: 0 };

function cardSource_(s) {
  return (s && s.budget && s.budget.enabled && s.budget.cards) ? s.budget.cards.source : 'off';
}

function storeWords_(s) {
  return String(s.budget.storeWords || '').split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
}

/** The scheduled task. Skips a run that comes too soon after the last one (SimpleFIN allows 24 requests a day). */
function syncCardSpending() {
  const st = JSON.parse(PropertiesService.getScriptProperties().getProperty('CARD_STATUS') || '{}');
  const gapMin = cardSource_(getSettings_()) === 'simplefin' ? 60 : 10;
  if (st.lastTry && Date.now() - st.lastTry < gapMin * 6e4) return { ok: true, added: 0, msg: 'Checked a moment ago.' };
  return runCardSync_();
}

/** Runs whichever source is turned on. Does nothing when it's off. */
function runCardSync_() {
  const s = getSettings_();
  const src = cardSource_(s);
  if (src === 'simplefin') return syncSimplefin_(s);
  if (src === 'feed') return syncFeed_(s);
  if (src === 'email') return scanCardAlerts();
  return { ok: true, added: 0, msg: 'Card spending is off.' };
}

/** Logs purchases not already in the sheet (each one's id goes in column E). */
function logPurchases_(rows) {
  const sh = budgetSheet_();
  const seen = {};
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 5, sh.getLastRow() - 1, 1).getValues().forEach(r => { if (r[0]) seen[String(r[0])] = true; });
  }
  let added = 0;
  rows.forEach(r => {
    if (!r.id || seen[r.id] || !isFinite(r.amount) || !r.amount || isNaN(r.date)) return;
    sh.appendRow([r.date, Math.round(r.amount * 100) / 100, r.store, r.source, r.id]);
    seen[r.id] = true;
    added++;
  });
  return added;
}

function cardStatus_(ok, msg) {
  const props = PropertiesService.getScriptProperties();
  const st = JSON.parse(props.getProperty('CARD_STATUS') || '{}');
  st.lastTry = Date.now();
  if (ok) { st.lastOk = Date.now(); st.msg = ''; } else { st.msg = msg; }
  props.setProperty('CARD_STATUS', JSON.stringify(st));
}

/** For the hub screen: only says something when the sync has been failing for a while. */
function cardSyncStatus_(s) {
  const src = cardSource_(s);
  const hours = CARD_ALERT_AFTER_HOURS[src];
  if (!hours) return { down: false };
  const st = JSON.parse(PropertiesService.getScriptProperties().getProperty('CARD_STATUS') || '{}');
  if (!st.lastTry) return { down: false };
  const stale = !st.lastOk || Date.now() - st.lastOk > hours * 36e5;
  return stale ? { down: true, msg: 'Card sync is down: ' + (st.msg || 'no answer') } : { down: false };
}

/* ---------- SimpleFIN ---------- */

/** Splits "https://user:pass@host/path" into a URL and a Basic auth header. */
function simplefinAuth_(accessUrl) {
  const m = /^https:\/\/([^:@\/]+):([^@\/]+)@(.+)$/.exec(String(accessUrl || '').trim());
  if (!m) throw new Error('The saved SimpleFIN link looks wrong. Disconnect and connect again.');
  return { base: 'https://' + m[3].replace(/\/+$/, ''), header: 'Basic ' + Utilities.base64Encode(m[1] + ':' + m[2]) };
}

function simplefinGet_(query) {
  const access = PropertiesService.getScriptProperties().getProperty('SIMPLEFIN_ACCESS');
  if (!access) throw new Error('SimpleFIN isn\'t connected yet. Open Hub setup and follow the SimpleFIN steps.');
  const a = simplefinAuth_(access);
  const res = UrlFetchApp.fetch(a.base + '/accounts?' + query, { headers: { Authorization: a.header }, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code === 402) throw new Error('SimpleFIN says the subscription needs paying. Check your SimpleFIN account.');
  if (code === 403) throw new Error('SimpleFIN no longer accepts this connection. In Hub setup, disconnect and connect again with a new code.');
  if (code !== 200) throw new Error('SimpleFIN answered with error ' + code + '.');
  const body = JSON.parse(res.getContentText());
  // SimpleFIN's limit message arrives as an error with no accounts
  const errs = (body.errors || []).concat((body.errlist || []).map(e => e.msg || e.code));
  if (errs.length && !(body.accounts || []).length) throw new Error('SimpleFIN: ' + errs.join(' '));
  return body;
}

/** Account list for the setup screen: card or bank name plus institution. */
function simplefinAccountList_(body) {
  const conns = {};
  (body.connections || []).forEach(c => { conns[c.conn_id] = c.name || c.org_name || ''; });
  return (body.accounts || []).map(a => ({
    id: String(a.id),
    name: String(a.name || 'Account'),
    org: (a.org && (a.org.name || a.org.domain)) || conns[a.conn_id] || ''
  }));
}

/** Setup screen: turns the code from SimpleFIN into a saved connection and lists the accounts. */
function simplefinConnect(key, token) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  let claimUrl = '';
  try { claimUrl = Utilities.newBlob(Utilities.base64Decode(String(token || '').replace(/\s+/g, ''))).getDataAsString().trim(); }
  catch (err) { claimUrl = ''; }
  if (!/^https:\/\/[^\s]+\/claim\/[^\s]+$/.test(claimUrl)) {
    throw new Error('That doesn\'t look like a SimpleFIN setup code. Copy the whole code from SimpleFIN (My Account > Apps > New Connection) and paste it again.');
  }
  const res = UrlFetchApp.fetch(claimUrl, { method: 'post', payload: '', muteHttpExceptions: true });
  if (res.getResponseCode() === 403) {
    throw new Error('SimpleFIN says this code was already used. Each code works only once: make a new one (My Account > Apps > New Connection) and paste that.');
  }
  if (res.getResponseCode() !== 200) throw new Error('SimpleFIN didn\'t accept the code (error ' + res.getResponseCode() + ').');
  const access = res.getContentText().trim();
  simplefinAuth_(access);   // checks the shape
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SIMPLEFIN_ACCESS', access);
  return simplefinRefreshAccounts(key);
}

/** Setup screen: reads the account names again (one SimpleFIN request). */
function simplefinRefreshAccounts(key) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  const accounts = simplefinAccountList_(simplefinGet_('balances-only=1'));
  PropertiesService.getScriptProperties().setProperty('SIMPLEFIN_ACCOUNTS', JSON.stringify(accounts));
  return { connected: true, accounts: accounts };
}

/** Setup screen: forgets the SimpleFIN connection. */
function simplefinDisconnect(key) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('SIMPLEFIN_ACCESS');
  props.deleteProperty('SIMPLEFIN_ACCOUNTS');
  return { connected: false, accounts: [] };
}

function syncSimplefin_(s) {
  const picked = (s.budget.cards.accounts || []);
  try {
    if (!picked.length) throw new Error('No cards are ticked. Open Hub setup and tick the cards you buy groceries with.');
    const words = storeWords_(s);
    const now = new Date();
    const start = Math.floor(new Date(now.getFullYear(), now.getMonth(), 1 - 7).getTime() / 1000);   // a week before the 1st
    const q = 'start-date=' + start + picked.map(id => '&account=' + encodeURIComponent(id)).join('');
    const body = simplefinGet_(q);
    const rows = [];
    (body.accounts || []).forEach(a => {
      if (picked.indexOf(String(a.id)) < 0) return;
      (a.transactions || []).forEach(t => {
        if (t.pending) return;
        const text = [t.description, t.payee, t.memo].filter(Boolean).join(' ').toLowerCase();
        const store = words.find(w => text.indexOf(w) >= 0);
        if (!store) return;
        const when = Number(t.posted) || Number(t.transacted_at) || 0;
        rows.push({
          id: 'sf:' + a.id + ':' + t.id,
          date: when ? new Date(when * 1000) : new Date(NaN),
          amount: -Number(t.amount),            // money out is negative in SimpleFIN; a refund lowers the total
          store: titleCase_(store) + ' (' + String(a.name || 'card') + ')',
          source: 'SimpleFIN'
        });
      });
    });
    const added = logPurchases_(rows);
    cardStatus_(true);
    return { ok: true, added: added, found: rows.length };
  } catch (err) {
    cardStatus_(false, err.message);
    return { ok: false, msg: err.message };
  }
}

/* ---------- Your own feed ---------- */

function syncFeed_(s) {
  const url = s.budget.cards.feedUrl;
  const key = PropertiesService.getScriptProperties().getProperty('FEED_KEY') || '';
  try {
    if (!/^https:\/\//.test(url || '')) throw new Error('Add your feed\'s https address in Hub setup.');
    const now = new Date();
    const since = Utilities.formatDate(new Date(now.getFullYear(), now.getMonth(), 1 - 7), tz_(), 'yyyy-MM-dd');
    const res = UrlFetchApp.fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'since=' + since,
      { headers: key ? { 'X-Hub-Key': key } : {}, muteHttpExceptions: true, followRedirects: true });
    const code = res.getResponseCode();
    let body = {};
    try { body = JSON.parse(res.getContentText()); } catch (err) { body = {}; }
    if (code === 401 || code === 403) throw new Error('Your feed didn\'t accept the key.');
    if (code !== 200 || !body.ok) throw new Error('Your feed answered: ' + (body.error || ('error ' + code)));
    const rows = (body.transactions || []).map(t => {
      const p = String(t.date || '').split('-');
      return {
        id: 'feed:' + t.id,
        date: p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : new Date(NaN),
        amount: Number(t.amount),
        store: (t.store || 'Groceries') + (t.card ? ' (' + t.card + ')' : ''),
        source: 'Feed'
      };
    });
    const added = logPurchases_(rows);
    cardStatus_(true);
    return { ok: true, added: added, found: rows.length };
  } catch (err) {
    cardStatus_(false, String(err.message || err).indexOf('Address unavailable') >= 0 ? 'Couldn\'t reach your feed.' : err.message);
    return { ok: false, msg: err.message };
  }
}

/* ---------- Purchase-alert emails ---------- */

/**
 * Hourly (if turned on): reads recent card-alert emails and logs purchases at grocery stores.
 * Turn on "email me for every purchase" alerts in your card's app for this to work.
 * Many cards (for example some that only send app notifications) never send these emails.
 */
function scanCardAlerts() {
  const s = getSettings_();
  if (cardSource_(s) !== 'email' || !s.budget.alertQuery) return { ok: false, msg: 'Purchase-alert emails are off.' };
  const words = storeWords_(s);
  const skip = /(offer|statement|reward|earn|cash ?back|payment (received|due|scheduled)|autopay|points|declined)/i;
  const rows = [];
  try {
  GmailApp.search('(' + s.budget.alertQuery + ') newer_than:3d', 0, 50).forEach(thread => {
    thread.getMessages().forEach(msg => {
      const subject = msg.getSubject() || '';
      if (skip.test(subject)) return;
      const text = (subject + ' ' + msg.getPlainBody()).replace(/\s+/g, ' ');
      const store = words.find(w => text.toLowerCase().indexOf(w) >= 0);
      if (!store) return;
      const amt = text.match(/\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+\.\d{2})/);
      if (!amt) return;
      const amount = parseFloat(amt[1].replace(/,/g, ''));
      if (!(amount > 0 && amount < 2000)) return;
      rows.push({ id: msg.getId(), date: msg.getDate(), amount: amount, store: titleCase_(store), source: 'Card alert' });
    });
  });
  } catch (err) {
    cardStatus_(false, err.message);
    return { ok: false, msg: err.message };
  }
  const added = logPurchases_(rows);
  cardStatus_(true);
  return { ok: true, added: added, found: rows.length };
}

/** Setup screen "Check now" button: runs the card sync once and reports what happened. */
function checkCardsNow(key) {
  if (auth_(key) !== 'hub') throw new Error('Not allowed');
  return runCardSync_();
}

/** Run from the editor to check the card sync right now. */
function testCardSync() {
  ownerOnly_();
  const r = runCardSync_();
  Logger.log(r.ok ? ('Working. Found ' + r.found + ' grocery purchase(s); ' + r.added + ' new one(s) added to the spending sheet.')
                  : ('Not working yet: ' + r.msg));
}

/* ============================================================
 * SETUP — run once from the editor
 * ============================================================ */

const VERSION = '1.1';

function setup() {
  if (typeof Tasks === 'undefined') {
    Logger.log('STOP: the Google Tasks service is missing. Paste in appsscript.json from the repo ' +
               '(or click Services + > Google Tasks API > Add), save, and run setup again.');
    return;
  }
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('HUB_KEY')) props.setProperty('HUB_KEY', Utilities.getUuid().replace(/-/g, ''));
  if (!props.getProperty('KIDS_KEY')) props.setProperty('KIDS_KEY', Utilities.getUuid().replace(/-/g, ''));

  // Touch each service once so Google asks for every permission now, not later.
  Tasks.Tasklists.list({ maxResults: 1 });
  CalendarApp.getDefaultCalendar();
  const myTz = CalendarApp.getDefaultCalendar().getTimeZone();
  if (myTz !== tz_()) {
    Logger.log('NOTE: this project\'s time zone is ' + tz_() + ' but your calendar uses ' + myTz + '. ' +
               'Fix it under Project Settings (gear icon) > Time zone, so the Sunday reset and morning emails run at the right hour.');
  }
  const s = getSettings_();
  if (s) installTriggers_(s);
  UrlFetchApp.getRequest('https://www.simplefin.org/');   // asks now for the outside-connection permission (SimpleFIN / feed)
  Logger.log('Family Hub ' + VERSION + ': setup done. Next: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Then run showLinks.');
}

/** After deploying, run this to get your links. */
function showLinks() {
  const props = PropertiesService.getScriptProperties();
  const base = ScriptApp.getService().getUrl();
  if (!base) { Logger.log('Deploy the web app first (Deploy > New deployment > Web app).'); return; }
  if (!props.getProperty('HUB_KEY')) { Logger.log('Run setup first.'); return; }
  Logger.log('HUB LINK (keep private; open it on your TV):  ' + base + '?k=' + props.getProperty('HUB_KEY'));
  Logger.log('KIDS PHONE LINK:                              ' + base + '?k=' + props.getProperty('KIDS_KEY'));
  Logger.log('SETUP SCREEN (change settings later):         ' + base + '?k=' + props.getProperty('HUB_KEY') + '&view=setup');
}

/** Run to send today's kid emails right now, as a test. */
function testKidsEmail() { ownerOnly_(); dailyKidsEmail(true); }

function installTriggers_(s) {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  if (s.shopping.weeklyReset) ScriptApp.newTrigger('weeklyReset').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(0).nearMinute(5).create();
  if (s.dailyEmail.enabled && s.kids.some(k => k.email)) ScriptApp.newTrigger('dailyKidsEmail').timeBased().everyDays(1).atHour(s.dailyEmail.hour).create();
  const src = cardSource_(s);
  if (src === 'simplefin') ScriptApp.newTrigger('syncCardSpending').timeBased().everyHours(SIMPLEFIN_EVERY_HOURS).create();
  if (src === 'feed' || (src === 'email' && s.budget.alertQuery)) ScriptApp.newTrigger('syncCardSpending').timeBased().everyHours(1).create();
  if (s.points.enabled || s.reminders.enabled) ScriptApp.newTrigger('syncKidReminders').timeBased().everyMinutes(15).create();
}

/* ============================================================
 * HELPERS
 * ============================================================ */

/** Editor-only tools: refuse when called from a hub or kids' page. */
function ownerOnly_() {
  let a = '', e = '';
  try { a = Session.getActiveUser().getEmail(); e = Session.getEffectiveUser().getEmail(); } catch (err) { /* treat as not the owner */ }
  if (!a || a !== e) throw new Error('Run this from the Apps Script editor.');
}

/** True the first time it's asked on a given day (optionally Sundays only), so a stray extra run does nothing. */
function onceToday_(prop, sundayOnly) {
  const now = new Date();
  if (sundayOnly && Utilities.formatDate(now, tz_(), 'u') !== '7') return false;
  const today = Utilities.formatDate(now, tz_(), 'yyyy-MM-dd');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty(prop) === today) return false;
    props.setProperty(prop, today);
    return true;
  } finally { lock.releaseLock(); }
}

function startOfDay_(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

function startOfWeek_() {
  const d = startOfDay_(new Date());
  d.setDate(d.getDate() - d.getDay());   // back to Sunday
  return d;
}

function prettyDay_(ymd) {
  const p = ymd.split('-');
  return Utilities.formatDate(new Date(+p[0], +p[1] - 1, +p[2]), tz_(), 'EEE MMM d');
}

function titleCase_(s) { return s.replace(/\b\w/g, c => c.toUpperCase()); }

function esc_(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
