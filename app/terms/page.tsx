import type { Metadata } from "next";
import Link from "next/link";
import { LegalCallout, LegalPage, LegalSection } from "@/components/legal/legal-page";
import { GOVERNING_LAW, LEGAL_CONTACT_EMAIL, LEGAL_LAST_UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Use - Scholia Notes",
  description:
    "The terms for using Scholia: a free, non-commercial Bible study tool provided as-is.",
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Use"
      updated={LEGAL_LAST_UPDATED}
      summary={
        <>
          Scholia is free to use and will stay that way. These terms exist so both sides know where
          they stand: you keep your notes, we make no promises we cannot keep, and the study data
          comes with the licences its publishers attached to it.
        </>
      }
    >
      <LegalSection id="agreement" title="1. The agreement">
        <p>
          By creating an account or using Scholia, you accept these terms. If you do not accept
          them, please do not use the service. Scholia is operated by an individual, not a company,
          as a free and non-commercial project, and can be reached at{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
        </p>
      </LegalSection>

      <LegalSection id="service" title="2. What Scholia is">
        <p>
          Scholia is a note-taking tool for Bible study. It lets you write notes, attach verses to
          them, and read open datasets - the biblical text, tagged Hebrew and Greek, lexicons, cross
          references, geography, people and events - alongside the passage you are studying.
        </p>
        <p>
          It is a study aid, not an authority. The data it displays was assembled by others, is
          incomplete in places and contested in others, and is presented for study rather than as
          settled fact. Scholia does not provide theological, historical, legal, medical or
          professional advice of any kind.
        </p>
      </LegalSection>

      <LegalSection id="account" title="3. Your account">
        <p>
          You need an account to save notes. Keep your password and any API keys to yourself:
          anyone holding them can read and change your notes. You are responsible for what happens
          under your account, and for telling us at{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> if you think it has
          been compromised. Revoke a key you no longer use.
        </p>
        <p>You must be old enough to hold an account under the law where you live, and at least 13.</p>
      </LegalSection>

      <LegalSection id="your-content" title="4. Your notes stay yours">
        <p>
          You own what you write. We claim no ownership of your notes and no right to publish,
          license or sell them. You grant us only the narrow permission needed to run the service:
          to store your notes, back them up, and send them back to you or to a script you have
          authorised. That permission ends when you delete the content or close your account.
        </p>
        <p>
          You are responsible for what you put into your notes. Do not store anything unlawful, and
          do not paste in copyrighted material you have no right to copy.
        </p>
      </LegalSection>

      <LegalSection id="acceptable-use" title="5. Fair use of a free service">
        <p>Please do not:</p>
        <ul>
          <li>
            attack the service, probe it for vulnerabilities without permission, or try to reach
            accounts and data that are not yours;
          </li>
          <li>
            hammer the API hard enough to degrade it for other people, or bulk-scrape it as a
            substitute for getting the underlying datasets from their publishers - see{" "}
            <Link href="/credits">Sources &amp; licenses</Link> for where they live;
          </li>
          <li>resell access to Scholia, or present it as your own service;</li>
          <li>use Scholia to harass anyone or to distribute malware.</li>
        </ul>
        <p>
          If you are doing research or building something that needs heavy access, write to us - a
          conversation is usually cheaper than a rate limit.
        </p>
      </LegalSection>

      <LegalSection id="third-party-data" title="6. The study data and its licences">
        <p>
          The datasets Scholia displays belong to their publishers and carry their own licences,
          including Creative Commons Attribution, Creative Commons Attribution-ShareAlike and the
          Open Database Licence. Those terms travel with the data: if you copy material out of
          Scholia and republish it, you are bound by the licence on that material, not by these
          terms. Every source, publisher and licence is listed on the{" "}
          <Link href="/credits">Sources &amp; licenses</Link> page.
        </p>
      </LegalSection>

      <LegalSection id="availability" title="7. Availability, and honesty about it">
        <p>
          Scholia is maintained by one person and offered at no charge. It may be slow, may be
          offline for maintenance, may lose features, and may one day shut down. There is no uptime
          guarantee and no support commitment. If the service is ever discontinued, we will give
          reasonable notice and a way to export your notes.
        </p>
        <p>
          <strong>Keep your own copies of anything you would hate to lose.</strong> Backups exist,
          but a free hobby service is not the right place for the only copy of work that matters to
          you.
        </p>
      </LegalSection>

      <LegalSection id="warranty" title="8. No warranty">
        <p>
          Scholia is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of
          any kind, whether express or implied, including any implied warranties of
          merchantability, fitness for a particular purpose, accuracy, or non-infringement. We do
          not warrant that the service will be uninterrupted, error-free, secure, or that the data
          it displays is accurate or complete.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="9. Limitation of liability">
        <p>
          To the fullest extent permitted by law, we are not liable for any indirect, incidental or
          consequential loss, nor for lost data, lost profits or lost opportunity, arising from your
          use of or inability to use Scholia. Since Scholia is provided free of charge, our total
          liability to you for any claim relating to the service is limited to the amount you have
          paid for it, which is nothing.
        </p>
        <p>
          Nothing in these terms excludes liability that cannot lawfully be excluded, such as
          liability for fraud or for death or personal injury caused by negligence.
        </p>
      </LegalSection>

      <LegalSection id="termination" title="10. Ending the arrangement">
        <p>
          You may stop using Scholia at any time and ask us to delete your account and its contents.
          We may suspend or close an account that breaks these terms, that endangers the service, or
          that is used unlawfully - and where it is reasonable to do so, we will tell you why first.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="11. Changes to these terms">
        <p>
          These terms may change as the service does. The date at the top of the page shows when
          they last did. Continuing to use Scholia after a change means you accept the updated
          terms; if you do not, close your account.
        </p>
      </LegalSection>

      <LegalSection id="law" title="12. Governing law">
        <p>
          These terms are governed by the laws of {GOVERNING_LAW}, and the courts of {GOVERNING_LAW}{" "}
          have jurisdiction over any dispute arising from them. If you are a consumer elsewhere,
          this does not remove protections you have under the mandatory law of your own country.
        </p>
      </LegalSection>

      <LegalCallout>
        Scholia will not start charging you for what is already here, will not put adverts in your
        notes, and will not sell your data. If that ever has to change, you will be told plainly and
        given the chance to take your notes and leave.
      </LegalCallout>

      <p className="text-sm text-[#6f6458]">
        See also our <Link href="/privacy">Privacy Policy</Link> and the{" "}
        <Link href="/credits">sources and licences</Link> behind the study data.
      </p>
    </LegalPage>
  );
}
