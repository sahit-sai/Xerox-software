import type { Metadata } from 'next';
import { LegalPage, Section } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacy policy' };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="21 December 2026">
      <p>
        This page explains what PrintQ collects when you print at a PrintQ kiosk, why, and how long we keep it. You can
        print without creating an account.
      </p>

      <Section title="What we collect">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>The file you upload.</strong> We store it only so the kiosk can print it.
          </li>
          <li>
            <strong>Order details.</strong> The kiosk, page count, copies, colour and sides you chose, the price, your
            token number and whether each page printed.
          </li>
          <li>
            <strong>Payment details from Razorpay.</strong> The Razorpay order and payment IDs, the amount, and the
            phone number or email address you gave Razorpay at checkout. We never receive your UPI PIN, card number or
            bank login.
          </li>
          <li>
            <strong>Your recent orders on your phone.</strong> Your browser keeps a short list of your recent orders
            so you can reopen their status. This stays on your device; clear your browser data to remove it.
          </li>
        </ul>
        <p>We do not use advertising trackers or sell your data.</p>
      </Section>

      <Section title="How we use it">
        <p>
          To print your order, show its status, take payment, issue refunds for pages that fail to print, keep
          business and tax records, and answer questions about an order.
        </p>
      </Section>

      <Section title="How long we keep it">
        <ul className="list-disc space-y-2 pl-5">
          <li>Your file is deleted as soon as it prints. If it never prints, it is deleted within two days.</li>
          <li>Orders that are started but never paid are cancelled, and their files deleted, within two days.</li>
          <li>Order and payment records are kept as long as the law requires for accounts and tax.</li>
        </ul>
      </Section>

      <Section title="Who we share it with">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Razorpay</strong>, to process payments and refunds.
          </li>
          <li>
            <strong>Our hosting and storage providers</strong> (Vercel and Supabase), which run the service and store
            files and records on our behalf.
          </li>
          <li>
            <strong>The kiosk</strong> you chose, which downloads your file to print it.
          </li>
        </ul>
        <p>We share information with authorities only when the law requires it.</p>
      </Section>

      <Section title="Your choices">
        <p>
          You can ask us for a copy of the order records linked to your phone number or email, or ask us to correct
          or delete them where the law allows. Use the contact details below.
        </p>
      </Section>

      <Section title="Changes">
        <p>If we change this policy, we will update the date at the top of this page.</p>
      </Section>
    </LegalPage>
  );
}
