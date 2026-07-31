import type { Metadata } from "next";
import Link from "next/link";
import { LegalCallout, LegalPage, LegalSection } from "@/components/legal/legal-page";
import { GOVERNING_LAW, LEGAL_CONTACT_EMAIL, LEGAL_LAST_UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy - Scholia Notes",
  description:
    "What Scholia stores, who processes it, and how to get your notes exported or deleted.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      updated={LEGAL_LAST_UPDATED}
      summary={
        <>
          Scholia is a free, non-commercial Bible study tool run by an individual. It keeps the least
          it can: an account so your notes come back to you, and the notes themselves. Nothing is
          sold, nothing is shared with advertisers, and your notes are not used to train any model.
        </>
      }
    >
      <LegalSection id="who-we-are" title="1. Who this policy is from">
        <p>
          Scholia (&quot;Scholia&quot;, &quot;we&quot;, &quot;us&quot;) is operated by an
          individual, not a company, as a free and non-commercial project. For anything in this
          policy - questions, requests, complaints - write to{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
        </p>
      </LegalSection>

      <LegalSection id="what-we-collect" title="2. What we collect">
        <p>Three things, and nothing beyond them:</p>
        <ul>
          <li>
            <strong>Your account.</strong> Your email address, and a password if you signed up with
            one. Passwords are handled by our authentication provider and stored as hashes - they
            are never visible to us. If you sign in with Google instead, Google tells us your email
            address and basic profile details; we never receive your Google password.
          </li>
          <li>
            <strong>Your notes.</strong> The titles and contents of the notes you write, the verses
            you attach to them, and the times they were created and last changed.
          </li>
          <li>
            <strong>API keys.</strong> If you create a key for scripts, we store its label, its
            permissions, its creation and expiry times, and a hash of the key. The key itself is
            shown once and never stored in a readable form.
          </li>
        </ul>
        <p>
          We do not ask for your name, your address, your phone number, your church or your date of
          birth. We do not collect payment details, because there is nothing to pay for.
        </p>
      </LegalSection>

      <LegalSection id="technical-data" title="3. Technical data and analytics">
        <ul>
          <li>
            <strong>Sign-in session.</strong> Your browser stores a session token so you stay signed
            in between visits. It is strictly necessary for the app to work; clearing your browser
            storage signs you out.
          </li>
          <li>
            <strong>Analytics.</strong> We use Vercel Analytics and Speed Insights to count page
            views and measure page loading performance. It records the page visited, the referring
            site, and coarse device, browser and country information. It sets no advertising cookies
            and does not follow you across other websites; the results we see are aggregate counts,
            not a profile of you.
          </li>
          <li>
            <strong>Server logs.</strong> Our hosting providers keep short-lived operational logs,
            which include IP addresses, for security and debugging. We do not use them to build a
            picture of individual users.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="why" title="4. Why we hold it">
        <p>
          To sign you in and keep you signed in; to store your notes and give them back to you on
          your next visit; to let scripts you have authorised reach your own data; to keep the
          service secure and working; and to understand, in aggregate, whether the site is being
          used and whether it is fast enough. That is the whole list.
        </p>
      </LegalSection>

      <LegalSection id="who-processes" title="5. Who else processes it">
        <p>
          Scholia is a small project and it stands on other people&apos;s infrastructure. These
          providers process data on our instructions, and only to run the service:
        </p>
        <ul>
          <li>
            <strong>Supabase</strong> - accounts, sign-in and authentication tokens.
          </li>
          <li>
            <strong>Vercel</strong> - hosting for this website, plus the analytics described above.
          </li>
          <li>
            <strong>Render</strong> - hosting for the API server and the database that holds your
            notes.
          </li>
          <li>
            <strong>Google</strong> - only if you choose to sign in with Google, and only to the
            extent needed to complete that sign-in.
          </li>
        </ul>
        <p>
          We do not sell your data, rent it, trade it, or hand it to advertisers or data brokers. We
          would disclose data only if we were legally required to, and never as a matter of routine.
        </p>
      </LegalSection>

      <LegalSection id="transfers" title="6. Where your data lives">
        <p>
          These providers run their servers outside {GOVERNING_LAW}, mainly in the European Union
          and the United States, so your data is stored and processed abroad. By using Scholia you
          understand that this is where the service runs.
        </p>
      </LegalSection>

      <LegalSection id="retention" title="7. How long we keep it">
        <p>
          Your notes stay until you delete them or ask us to close your account. A deleted note is
          removed from the live database; backups taken before the deletion may retain a copy for a
          short period until they roll over. Revoked API keys are kept as revoked records so an old
          key cannot be reused.
        </p>
      </LegalSection>

      <LegalSection id="your-rights" title="8. Your rights">
        <p>You can ask us to:</p>
        <ul>
          <li>tell you what we hold about you;</li>
          <li>send you a copy of your notes in a machine-readable form;</li>
          <li>correct anything that is wrong;</li>
          <li>delete your account and everything attached to it.</li>
        </ul>
        <p>
          Email <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> from the address
          on your account and we will act on it. There is no charge, and no attempt will be made to
          talk you out of leaving. Depending on where you live, you may also have the right to
          complain to a data protection authority.
        </p>
      </LegalSection>

      <LegalSection id="security" title="9. Security">
        <p>
          Traffic to the site and the API is encrypted in transit. Passwords and API keys are stored
          as hashes, never as readable text. Access to your notes requires a token issued to your
          account. No system is perfect, and this one is maintained by one person - if you would not
          want something read by anyone else under any circumstances, think twice before typing it
          into any web app, including this one.
        </p>
      </LegalSection>

      <LegalSection id="children" title="10. Children">
        <p>
          Scholia is not directed at children under 13, and we do not knowingly create accounts for
          them. If you believe a child has signed up, write to us and the account will be removed.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="11. Changes to this policy">
        <p>
          If this policy changes, the date at the top of the page changes with it. If a change is
          significant - a new processor, a new category of data - we will say so clearly in the app
          rather than quietly editing the text.
        </p>
      </LegalSection>

      <LegalCallout>
        Your notes are yours. We do not read them for analysis, mine them for content, or use them
        to train machine learning models.
      </LegalCallout>

      <p className="text-sm text-[#6f6458]">
        See also our <Link href="/terms">Terms of Use</Link> and the{" "}
        <Link href="/credits">sources and licences</Link> behind the study data.
      </p>
    </LegalPage>
  );
}
