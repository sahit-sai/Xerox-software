import type { Metadata } from 'next';
import { LegalPage, Section } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Terms and conditions' };

export default function Terms() {
  return (
    <LegalPage title="Terms and conditions" updated="21 December 2026">
      <p>
        These terms apply when you use a PrintQ kiosk or this website to print. By paying for an order you agree to
        them.
      </p>

      <Section title="The service">
        <p>
          PrintQ lets you upload a PDF, JPG or PNG from your phone, pay online, and collect the printed pages from the
          kiosk you chose. Files can be up to 25 MB and 300 pages.
        </p>
      </Section>

      <Section title="Prices and payment">
        <p>
          Each kiosk sets its own prices. The full price is shown before you pay. Payments are processed by Razorpay,
          and an order prints only after the payment is confirmed.
        </p>
      </Section>

      <Section title="Collecting your prints">
        <p>
          You receive a token number when you pay. Collect your pages from the kiosk tray when your token appears
          under Ready on the kiosk screen. Please collect them promptly; we are not responsible for pages taken by
          someone else after they have printed.
        </p>
      </Section>

      <Section title="Refunds">
        <ul className="list-disc space-y-2 pl-5">
          <li>If the printer stops partway, you are refunded for the pages that did not print.</li>
          <li>If an order cannot be printed at all, you are refunded in full.</li>
          <li>
            Refunds go back to the account you paid from. Razorpay usually completes them within 5 to 7 working
            days.
          </li>
          <li>
            We cannot refund pages that printed correctly because of a mistake in the file or the options you chose,
            such as the wrong pages, colour or number of copies. Please check your file and options before paying.
          </li>
        </ul>
      </Section>

      <Section title="What you may print">
        <p>
          Only upload files you have the right to print. Do not print anything illegal, including material that
          infringes copyright. We may cancel and refund an order that breaks these terms.
        </p>
      </Section>

      <Section title="Availability">
        <p>
          Kiosks can go offline or run out of paper or toner. The kiosk page shows whether it is taking orders before
          you pay. If a kiosk stops while your order is waiting, your order prints when the kiosk is back, or you can
          ask for a refund.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          Our responsibility for any order is limited to the amount you paid for it. Nothing in these terms limits
          rights you have under Indian consumer law.
        </p>
      </Section>

      <Section title="Changes">
        <p>We may update these terms. The version shown here when you pay applies to that order.</p>
      </Section>
    </LegalPage>
  );
}
