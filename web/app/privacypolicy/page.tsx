import type { Metadata } from "next";
import { PolicyLayout, PolicySection } from "@/components/policy-layout";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Style By Fiza's privacy policy explaining how we collect, use, and protect your data.",
  alternates: { canonical: "/privacypolicy" },
  openGraph: {
    title: "Privacy Policy | Style By Fiza",
    description: "Style By Fiza's privacy policy explaining how we collect, use, and protect your data.",
    url: "/privacypolicy",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Style By Fiza Privacy Policy" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy | Style By Fiza",
    description: "Style By Fiza's privacy policy explaining how we collect, use, and protect your data.",
    images: ["/opengraph-image"],
  },
};

const sections = [
  {
    title: "Information We Collect",
    content: (
      <ul>
        <li>
          <strong>Personal Information:</strong> When you create an account, place
          an order, or contact us, we collect your name, email address, phone
          number, shipping address, and payment details.
        </li>
        <li>
          <strong>Browsing Data:</strong> We automatically collect information
          such as your IP address, browser type, device information, and pages
          visited to improve your shopping experience.
        </li>
        <li>
          <strong>Cookies:</strong> We use cookies and similar tracking
          technologies to remember your preferences, analyze traffic, and
          personalise content.
        </li>
      </ul>
    ),
  },
  {
    title: "How We Use Your Information",
    content: (
      <ul>
        <li>Process and fulfil your orders, including sending order confirmations and updates.</li>
        <li>Communicate with you about your account, orders, and inquiries.</li>
        <li>Improve our website, products, and services based on your usage patterns.</li>
        <li>Send promotional emails and offers (only with your consent, which you can withdraw at any time).</li>
        <li>Prevent fraud and ensure the security of our platform.</li>
      </ul>
    ),
  },
  {
    title: "Payment Information",
    content:
      "We do not store your banking or card credentials on our servers. UPI payments are made directly through your chosen UPI app, and we only record the Transaction ID (UTR) or payment confirmation screenshot you submit for order verification.",
  },
  {
    title: "Third-Party Sharing",
    content:
      "We do not sell, trade, or rent your personal information to third parties. We may share your data with trusted service providers who assist us in operating our website, processing payments, delivering orders, and analysing customer behaviour — all under strict confidentiality agreements.",
  },
  {
    title: "Data Security",
    content:
      "We implement industry-standard security measures including SSL encryption, secure server infrastructure, and regular security audits to protect your personal information. However, no method of electronic storage is 100% secure, and we cannot guarantee absolute security.",
  },
  {
    title: "Your Rights",
    content:
      "You have the right to access, update, or delete your personal information at any time. You can do this by logging into your account settings or contacting us at styleby.fiza@gmail.com. You may also request a copy of the data we hold about you.",
  },
  {
    title: "Contact Us",
    content:
      "If you have any questions about this Privacy Policy or how we handle your data, please contact us at styleby.fiza@gmail.com or write to us at our registered address in Hyderabad, Telangana, India.",
  },
];

export default function PrivacyPolicyPage() {
  return (
    <PolicyLayout title="Privacy Policy" lastUpdated="1 July 2026">
      {sections.map((s) => (
        <PolicySection key={s.title} title={s.title}>
          {s.content}
        </PolicySection>
      ))}
    </PolicyLayout>
  );
}