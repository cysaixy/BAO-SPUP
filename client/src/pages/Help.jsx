import { Link, useLocation } from 'react-router-dom';
import { staffSession } from '../api.js';
import { BrandFooter, BrandHeader } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';

const SECTIONS = [
  { id: 'payers', label: 'Students, parents & payers' },
  { id: 'staff', label: 'BAO staff' },
  { id: 'admin', label: 'Administrator' },
];

const SUBTITLE = {
  payers: 'How to take a number and wait anywhere',
  staff: 'Guide for BAO staff at the counter',
  admin: 'Guide for the BAO administrator',
};
const BACK = { payers: ['/', 'Back to Take a number'], staff: ['/staff', 'Back to the queue'], admin: ['/admin', 'Back to Admin'] };

export default function Help() {
  const { hash } = useLocation();

  // One guide per page: the payer pages link to /help#payers, the staff dashboard to /help#staff,
  // the admin page to /help#admin. Staff and admin guides need the matching sign-in; without a link,
  // signed-in staff and admins get their own guide. (This only tidies the page; it is not a security control.)
  const role = staffSession()?.user.role;
  const can = { payers: true, staff: role === 'staff' || role === 'admin', admin: role === 'admin' };
  const wanted = hash.slice(1) || (role === 'admin' ? 'admin' : role === 'staff' ? 'staff' : 'payers');
  const askedForHidden = (wanted === 'staff' || wanted === 'admin') && !can[wanted];
  const show = askedForHidden || !SECTIONS.some((s) => s.id === wanted) ? 'payers' : wanted;
  const [backTo, backLabel] = BACK[show];

  return (
    <>
      <BrandHeader title="How to use BAO Queue" subtitle={SUBTITLE[show]} wide />
      <main className="mx-auto max-w-3xl space-y-8 p-5 pb-16">
        {askedForHidden && (
          <p className="notice notice-info flex-wrap items-center justify-between text-sm">
            <span className="flex items-start gap-2.5"><Icon name="lock" size={18} />
              <span>The {wanted === 'admin' ? 'administrator' : 'staff'} guide is shown after you sign in{wanted === 'admin' ? ' as an administrator' : ''}.</span>
            </span>
            <Link to="/staff/login" className="btn btn-secondary btn-md">Staff sign in</Link>
          </p>
        )}

        {show === 'payers' && (
        <Section id="payers" title="For students, parents and other payers" intro="Take a number from your phone, then go to class or do other things while you wait. No need to stand in line.">
          <Steps items={[
            ['Scan the QR code', 'Scan the QR code posted at the BAO entrance or on campus. It opens the BAO Queue page in your phone\'s browser. No app download needed.'],
            ['Tell us who you are', 'Tap Student / Parent, Employee, or Visitor. Suppliers choose Visitor.'],
            ['Choose the service', 'Pick the BAO counter you need. Read the short description under it if you\'re not sure.'],
            ['Choose the transaction', 'For example Registration fee, Down payment, Statement of Account or Exam permit.'],
            ['Assessment: choose your department', 'For Assessment, also pick your school or department (for example SITE or SNAHS). Some windows serve only certain departments.'],
            ['Enter your details', 'Your full name, and your Student ID or Employee ID. Visitors enter a contact number instead.'],
            ['Tap "Get my number"', 'You\'ll see your number (for example C-012), your position in line, the number being served now, the estimated wait, and a "come back by" time.'],
            ['Turn on alerts', 'Tap "Turn on alerts". Allow notifications. Your phone will alert you when you are a few numbers away and when it is your turn, even if the page is closed.'],
            ['Or add a calendar reminder', 'Tap "Add a calendar reminder". Your phone\'s calendar reminds you 10 minutes before your estimated turn. This works on every phone, including iPhone, with nothing to install.'],
            ['Go and come back on time', 'Go to class or work. Come back to the BAO before the "come back by" time. The ticket page updates by itself.'],
            ['When your phone says "It\'s your turn"', 'Go to the BAO right away and show your number at the window shown on your phone and on the TV.'],
            ['Rate your visit', 'After you are served, your ticket page asks you to rate the service from 1 to 5 stars. It takes a few seconds and helps the BAO improve.'],
          ]} />
          <Callout title="iPhone users: install the app for alerts">
            iPhones only show alerts from apps on the Home Screen (iOS 16.4 or later). In Safari, tap <b>Share</b> ⬆︎, then
            <b> Add to Home Screen</b>, then <b>Add</b>. Open <b>BAO Queue</b> from your Home Screen and turn on alerts.
            If you skip this, use the calendar reminder instead.
          </Callout>
          <Table head={['Service', 'Number starts with', 'Use it for']} rows={[
            ['Assessment', 'A', 'Statement of Account, clearance, exam permit, enrollment assessment'],
            ['Cashiering', 'C', 'Registration fee, down payment, tuition, other fees'],
            ['Check Requisition & Releasing', 'R', 'Release of approved checks'],
            ['Payroll', 'P', 'Payroll, benefits and deductions (employees)'],
          ]} />
          <Callout title="During enrollment">
            You visit the BAO twice. <b>Step 1:</b> take a <b>Cashiering</b> number for the Registration fee.
            <b> Step 4:</b> take an <b>Assessment</b> number for Enrollment assessment. After you are assessed, staff will move you to Cashiering
            for the down payment, so you <b>keep your place</b> in line. Your phone switches to the new number by itself.
          </Callout>
          <Faq items={[
            ['I missed my turn.', 'Staff wait 10 minutes after calling you. If you arrive later, tell the staff. They can put you back in line, 3 places behind.'],
            ['Can I take two numbers?', 'One number per service at a time. You can hold an Assessment and a Cashiering number together, but not two Cashiering numbers.'],
            ['I closed the page.', 'Open the BAO Queue page again on the same phone. Your ticket is shown at the top under "You have a ticket on this phone".'],
            ['It says the service stopped accepting tickets.', 'The cutoff time for today has passed. Come back the next office day, or ask at the counter.'],
            ['Is my name shown on the TV?', 'No. The display shows numbers only. Your details are used only by BAO staff and are deleted after a set number of days (RA 10173).'],
            ['I don\'t need my number anymore.', 'Open your ticket and tap "I don\'t need this number anymore". This moves everyone behind you up.'],
            ['I didn\'t get an alert.', 'Battery saver, Do Not Disturb or blocked notifications can stop alerts. Keep an eye on your ticket page or the calendar reminder, and the TV at the BAO.'],
            ['Why was someone who just arrived served before me?', 'Numbers are given in order of when they were taken. That person took a number earlier, then left and came back when called. If the BAO has a priority lane, senior citizens, PWDs and pregnant women are also served first. Your ticket shows the time it was issued.'],
            ['I am a senior citizen, PWD or pregnant.', 'If the BAO has turned on the priority lane, tick "Priority lane" near the end of the form when taking your number and show your senior citizen or PWD ID at the window. Without an ID, staff may move you to the regular line.'],
          ]} />
        </Section>
        )}

        {show === 'staff' && (
        <Section id="staff" title="For BAO staff" intro="Each staff account belongs to one service and one window. You only see and call clients for your own service.">
          <Steps items={[
            ['Log in', 'Open /staff/login on the counter computer and log in with the username and password the administrator gave you.'],
            ['Call the next client', 'Press "Call next". The next number in line moves to your window, the TV shows and announces it, and the client\'s phone alerts them. Everyone\'s position updates instantly.'],
            ['Serve', 'When you finish the transaction, press "Serve" (or the S key on the counter computer). Then call the next client.'],
            ['Recall', 'If the client hasn\'t arrived yet, press "Recall" (or R) to call the same number again.'],
            ['Skip', 'If the client still isn\'t there after the grace period (10 minutes unless the administrator changed it; the ring next to the client turns red and says Over), press "Skip" (or K). Skipping earlier asks you to confirm.'],
            ['Put back in line', 'If a skipped client arrives later, open "Skipped today" (the Skipped tab on a phone or tablet) and press "Put back in line". They go back 3 places behind, not to the end.'],
            ['Transfer', 'Assessment staff: after assessing a student who still has to pay, press "Transfer" ("Move" on a phone) and choose Cashiering. The student keeps their original place in the Cashiering line.'],
            ['Walk-in', 'For clients without a phone, press "Walk-in", enter their name (and ID if they have one) and tell them their number. Assessment walk-ins also need a department.'],
            ['Priority lane', 'When the administrator has turned it on, priority clients (senior, PWD, pregnant) show a gold PRIORITY tag and are called first. Check their ID; if they have none, point at their row in the waiting list and press "Regular line". You can also press "Make priority" for someone waiting. On a phone or tablet these buttons are always shown.'],
            ['Going on break', 'Use the "Your window" buttons in the white bar under the green top bar (Open, On break, Closed). The TV shows "Window N on break" and clients\' wait estimates stop counting your window. Pressing "Call next" or "Back to work" opens your window again. Finish your current client first.'],
            ['Assessment departments', 'If the administrator assigned departments to your window, "Call next" calls only clients of those departments (and clients with no department). Others are greyed out in your waiting list.'],
            ['Change your password', 'Press your name at the top right, choose "Change password", enter your current password and the new one twice (8 or more characters).'],
            ['Log out', 'Press your name at the top right and choose "Log out" at the end of your shift, especially on shared computers.'],
          ]} />
          <Callout title="Good practice">
            Finish (Serve, Skip or Transfer) the current client before calling the next one; the system won't let you call two at once.
            Never read client names aloud; call the number only.
          </Callout>
          <Callout title="The TV display">
            Open <b>/display</b> on the BAO TV (the "TV display" link at the top of your dashboard), press F11 for full screen and click the
            screen once to turn on the sound. It shows each counter's number, the next 3 numbers, and announces each call.
          </Callout>
        </Section>
        )}

        {show === 'admin' && (
        <Section id="admin" title="For the administrator" intro="The administrator sets up staff accounts and can run any counter.">
          <Steps items={[
            ['Log in', 'Use the admin account at /staff/login.'],
            ['Pick a service', 'Use the service dropdown at the top of the dashboard to manage the queue of Assessment, Cashiering, Check Releasing or Payroll.'],
            ['Help at any counter', 'Everything a staff member can do (call, serve, skip, transfer, walk-in) works for the admin on the chosen service.'],
            ['Open the Admin screen', 'Press "Admin" at the top of the dashboard. The menu on the left (tabs on a phone) has Reports, Services, Staff accounts and Office settings, plus links to the TV display, the QR poster and this guide.'],
            ['Reports', 'Pick a day or a date range to see tickets, served, no-shows, average waiting and service time per service, the busiest hours, each staff member\'s count, Assessment by department, and client satisfaction ratings and comments. Use "Export CSV" or "Print" in the bar above the report.'],
            ['Services', 'Change each service\'s name, description, cutoff time and usual minutes per client; close a service for the day; choose whether clients can take numbers by QR; add or hide transactions.'],
            ['Staff accounts', 'Press "New account", or "Edit" next to a person; the form opens on the right. Set their counter and window, reset their password, or turn off "Account active" for staff who leave. For Assessment staff, pick the departments their window serves (none picked means all departments).'],
            ['Office settings', 'Set the grace period, when the "your turn is near" alert is sent, how long client details are kept, the notice shown on the TV, the list of departments, and whether the priority lane (senior, PWD, pregnant) is on. It is off by default. Use the minus and plus buttons for numbers, the × on a department to remove it, and "Save settings" in the bar that appears at the bottom.'],
            ['Reset each day', 'Nothing to do: numbers start again at 001 every day automatically.'],
          ]} />
          <Callout title="Privacy (RA 10173)" tone="gold">
            Give each staff member their own account and don't share passwords. Remove accounts of staff who leave.
            Change all test passwords before the system goes live.
          </Callout>
        </Section>
        )}

        <p className="text-center text-sm"><Link to={backTo} className="font-semibold text-brand-700 underline underline-offset-3">{backLabel}</Link></p>
      </main>
      <BrandFooter />
    </>
  );
}

function Section({ id, title, intro, children }) {
  return (
    <section id={id} className="card scroll-mt-[calc(5.5rem+env(safe-area-inset-top))] space-y-4 p-6">
      <h2 className="font-display text-2xl font-extrabold tracking-tight text-brand-700">{title}</h2>
      <p className="text-ink-600">{intro}</p>
      {children}
    </section>
  );
}

function Steps({ items }) {
  return (
    <ol className="space-y-3">
      {items.map(([head, body], i) => (
        <li key={head} className="flex gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-800 text-sm font-bold text-gold-300">{i + 1}</span>
          <p><b className="text-brand-900">{head}.</b> <span className="text-ink-600">{body}</span></p>
        </li>
      ))}
    </ol>
  );
}

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="bg-brand-800 text-white">{head.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-b">{r.map((c, i) => <td key={i} className={`px-3 py-2 ${i === 1 ? 'font-bold text-brand-800' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Callout({ title, tone = 'green', children }) {
  const style = tone === 'gold' ? 'border-gold-500 bg-gold-100' : 'border-brand-700 bg-brand-50';
  return (
    <div className={`rounded-xl border-l-4 p-4 text-sm ${style}`}>
      <p className="mb-1 font-semibold text-brand-900">{title}</p>
      <p className="text-ink-600">{children}</p>
    </div>
  );
}

function Faq({ items }) {
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-brand-900">Common questions</h3>
      {items.map(([q, a]) => (
        <details key={q} className="rounded-xl border border-ink-200 bg-white p-3.5">
          <summary className="cursor-pointer font-medium">{q}</summary>
          <p className="mt-2 text-sm text-ink-600">{a}</p>
        </details>
      ))}
    </div>
  );
}
