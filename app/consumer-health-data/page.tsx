import { Activity } from 'lucide-react';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL_NAME, PRIVACY_UPDATED } from '@/lib/legal';

export const metadata = { title: 'Consumer Health Data Privacy Policy' };

// The stand-alone notice state health-data laws ask for (such as Washington's My Health My Data
// Act and Nevada's SB 370). Linked from every page. Keep it in step with /privacy.
export default function ConsumerHealthDataPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Link href="/dashboard" className="flex items-center gap-2 mb-8 text-gray-600 hover:text-gray-900">
          <Activity className="w-5 h-5 text-red-600" />
          <span className="font-semibold">Cleary Health</span>
        </Link>

        <div className="bg-white rounded-2xl border border-gray-200 p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Consumer Health Data Privacy Policy</h1>
          <p className="text-sm text-gray-500 mb-8">Last updated: {PRIVACY_UPDATED}. Operated by {LEGAL_NAME}. It adds to the <Link href="/privacy" className="underline">Privacy Policy</Link>.</p>

          <div className="prose prose-sm text-gray-700 space-y-6">
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">What we collect</h2>
              <p>The health events, symptoms, conditions, medications, measurements, doctor visits, notes and medical files you choose to enter or upload about yourself or a family member, the questions you ask the AI, and the AI summaries made from them.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Where it comes from</h2>
              <p>Only from you. We don&apos;t buy health data or get it from other companies, and we don&apos;t track you across other websites or apps.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Why we use it</h2>
              <p>Only to store and show it to you, prepare the doctor briefings and AI research summaries you ask for, answer your chat messages and read photos you attach to them, check that longer text you save is about health, and keep your account secure.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Who gets it</h2>
              <p><strong>We never sell your health data</strong>, never use it for advertising, and don&apos;t share it with anyone for their own use. We have no affiliated companies. These service providers process it for us:</p>
              <ul className="list-disc pl-5 space-y-1 mt-2">
                <li><strong>Cloudflare</strong> stores your records and uploaded files.</li>
                <li><strong>Vercel</strong> hosts the application, so your requests pass through its servers.</li>
                <li><strong>Anthropic</strong> (Claude AI) processes health data when you run an analysis, send a chat message, or save a longer note (five words or more), which is automatically checked to be about health.</li>
              </ul>
              <p className="mt-2">We may also have to hand over data when the law requires it.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">What we don&apos;t do</h2>
              <p>We don&apos;t use advertising trackers, pixels or ad SDKs, and we send no health data to ad companies. We don&apos;t use location to draw a virtual fence around clinics or other health places. If your health data is ever exposed without your permission, we will tell you, and we will tell regulators where the law says we must.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Your consent</h2>
              <p>We ask for your consent, with its own checkbox, before you can enter health data. You can withdraw it at any time by deleting your data or your account.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Your rights</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>Ask whether we collect or share your health data, and get a copy of it.</li>
                <li>Get a list of everyone who has received it, with a way to contact each one.</li>
                <li>Withdraw your consent.</li>
                <li>Delete it. Use &quot;Delete My Account&quot; in Settings, or ask us. We also pass your request to any provider that holds a copy. Copies in backups or logs can take up to six months to expire.</li>
              </ul>
              <p className="mt-2">These are free, and we won&apos;t treat you differently for using them. We answer within 45 days, after checking it&apos;s really you.</p>
              <p className="mt-2">If we turn you down, you can appeal by replying to our answer, and we&apos;ll respond in writing within 45 days. If the appeal is denied, you can complain to your state Attorney General (in Washington, at atg.wa.gov).</p>
            </section>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-2">How to ask</h2>
              <p>
                Contact {LEGAL_NAME}
                {CONTACT_EMAIL ? <> at <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a></> : <>, the application administrator who gave you access</>}.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
