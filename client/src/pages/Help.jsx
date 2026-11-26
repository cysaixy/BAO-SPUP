import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandFooter, BrandHeader } from '../components/Brand.jsx';

const SECTIONS = [
  { id: 'payers', label: 'Students, parents & payers' },
  { id: 'staff', label: 'BAO staff' },
  { id: 'admin', label: 'Administrator' },
];

export default function Help() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash]);

  return (
    <>
      <BrandHeader title="How to use BAO Queue" subtitle="Guide for payers, staff and administrators" wide />
      <main className="mx-auto max-w-3xl space-y-8 p-5 pb-16">
        <nav className="flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-full border border-brand-700 px-4 py-1.5 text-sm font-medium text-brand-800 hover:bg-brand-800 hover:text-white">
              {s.label}
            </a>
          ))}
        </nav>

        <Section id="payers" title="For students, parents and other payers" intro="Take a number from your phone, then go to class or do other things while you wait. No need to stand in line.">
          <Steps items={[
            ['Scan the QR code', 'Scan the QR code posted at the BAO entrance or on campus. It opens the BAO Queue page in your phone\'s browser. No app download needed.'],
            ['Tell us who you are', 'Tap Student / Parent, Employee, or Visitor / Supplier.'],
            ['Choose the service', 'Pick the BAO counter you need. Read the short description under it if you\'re not sure.'],
            ['Choose the transaction', 'For example Registration fee, Down payment, Statement of Account or Exam permit.'],
            ['Enter your details', 'Your full name, and your Student ID or Employee ID. Visitors enter a contact number instead.'],
            ['Tap "Get my number"', 'You\'ll see your number (for example C-012), your position in line, the number being served now, the estimated wait, and a "come back by" time.'],
            ['Go and come back on time', 'Keep the page open or bookmark it. Come back to the BAO before the "come back by" time. The page updates on its own.'],
            ['When the screen says "It\'s your turn"', 'Go to the BAO right away and show your number at the counter.'],
          ]} />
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
            ['Is my name shown on the TV?', 'No. The display shows numbers only. Your details are used only by BAO staff.'],
          ]} />
        </Section>

        <Section id="staff" title="For BAO staff" intro="Each staff account belongs to one service and one window. You only see and call clients for your own service.">
          <Steps items={[
            ['Log in', 'Open /staff/login on the counter computer and log in with the username and password the administrator gave you.'],
            ['Call the next client', 'Press "Call next". The next number in line moves to your window and the client\'s phone shows "It\'s your turn".'],
            ['Serve', 'When you finish the transaction, press "Serve". Then call the next client.'],
            ['Recall', 'If the client hasn\'t arrived yet, press "Recall" to call the same number again.'],
            ['Skip', 'If the client still isn\'t there after the 10-minute grace period (the timer turns red), press "Skip". Skipping earlier asks you to confirm.'],
            ['Put back in line', 'If a skipped client arrives later, find them under "Skipped today" and press "Put back in line". They go back 3 places behind, not to the end.'],
            ['Transfer', 'Assessment staff: after assessing a student who still has to pay, press "Transfer to Cashiering". The student keeps their original place in the Cashiering line.'],
            ['Walk-in', 'For clients without a phone, press "+ Walk-in", enter their name (and ID if they have one) and tell them their number.'],
            ['Log out', 'Press "Log out" at the end of your shift, especially on shared computers.'],
          ]} />
          <Callout title="Good practice">
            Finish (Serve, Skip or Transfer) the current client before calling the next one; the system won't let you call two at once.
            Never read client names aloud; call the number only.
          </Callout>
        </Section>

        <Section id="admin" title="For the administrator" intro="The administrator sets up staff accounts and can run any counter.">
          <Steps items={[
            ['Log in', 'Use the admin account at /staff/login.'],
            ['Pick a service', 'Use the service dropdown at the top of the dashboard to manage the queue of Assessment, Cashiering, Check Releasing or Payroll.'],
            ['Help at any counter', 'Everything a staff member can do (call, serve, skip, transfer, walk-in) works for the admin on the chosen service.'],
            ['Create staff accounts', 'For now this is done by the system team on the server computer, in the server folder: npm run user:create -- <username> <password> staff "<Full Name>" <A|C|R|P> <window>. Running it again with the same username changes that account (for example, a new password).'],
            ['Reset each day', 'Nothing to do: numbers start again at 001 every day automatically.'],
          ]} />
          <Callout title="Coming in a later update">
            Admin screens to manage services, transaction types, staff accounts, office hours and cutoff times, and daily reports
            (how many were served, average service time per service).
          </Callout>
          <Callout title="Privacy (RA 10173)" tone="gold">
            Give each staff member their own account and don't share passwords. Remove accounts of staff who leave.
            Change all test passwords before the system goes live.
          </Callout>
        </Section>

        <p className="text-center text-sm"><Link to="/" className="text-brand-800 underline">Back to Take a number</Link></p>
      </main>
      <BrandFooter />
    </>
  );
}

function Section({ id, title, intro, children }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-4 rounded-2xl border-t-4 border-gold-400 bg-white p-6 shadow-sm">
      <h2 className="font-display text-2xl font-extrabold text-brand-600">{title}</h2>
      <p className="text-slate-700">{intro}</p>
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
          <p><b className="text-brand-900">{head}.</b> <span className="text-slate-700">{body}</span></p>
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
  const style = tone === 'gold' ? 'border-gold-500 bg-gold-100' : 'border-brand-600 bg-brand-50';
  return (
    <div className={`rounded-lg border-l-4 p-4 text-sm ${style}`}>
      <p className="mb-1 font-semibold text-brand-900">{title}</p>
      <p className="text-slate-700">{children}</p>
    </div>
  );
}

function Faq({ items }) {
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-brand-900">Common questions</h3>
      {items.map(([q, a]) => (
        <details key={q} className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer font-medium">{q}</summary>
          <p className="mt-2 text-sm text-slate-700">{a}</p>
        </details>
      ))}
    </div>
  );
}
