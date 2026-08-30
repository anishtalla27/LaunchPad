import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ContactForm } from "@/components/ui/contact-form";
import { LegalFooter } from "@/components/ui/legal-footer";
import { legalConfig, LEGAL_EFFECTIVE_DATE } from "@/lib/legal-config";
import { CHILD_DATA_MODE } from "@/lib/release-safety";
import { BrandLogo } from "@/components/ui/brand-logo";

interface LegalDocument {
  title: string;
  intro: string;
  sections: Array<{ title: string; paragraphs?: string[]; items?: string[] }>;
}

const privacy: LegalDocument = {
  title: "Privacy notice",
  intro: "This notice explains what LaunchPad handles, why it is needed, and the choices available to users and families.",
  sections: [
    {
      title: "Information LaunchPad handles",
      items: CHILD_DATA_MODE === "local-only"
        ? [
            "Product plans, costs, prices, inventory, sales, goals, and other business information you choose to enter remain in this browser.",
            "Contact-form entries, including a name and message plus any optional email, message type, or subject you choose to provide.",
            "Limited device, request, and security information processed by the hosting provider to deliver and protect the site.",
          ]
        : [
            "Product plans, costs, prices, inventory, sales, goals, and other business information you choose to enter.",
            "An email address and authentication records when an email account is created.",
            "Device and security information needed to operate sign-in, prevent abuse, and keep the service reliable.",
            "Messages and relevant plan details sent to the AI helper when you choose to use an AI feature.",
            "Contact-form entries, including a name and message plus any optional email, message type, or subject you choose to provide.",
          ],
    },
    {
      title: "Where information is stored",
      paragraphs: CHILD_DATA_MODE === "local-only"
        ? [
            "LaunchPad saves business plans and tracker records in this browser. This release does not offer cloud accounts, and its built-in guidance does not send plan or chat content to an external AI provider.",
            "Contact-form submissions are stored in Supabase, separately from browser-saved business plans, so the operator can review and respond to them.",
            "LaunchPad is hosted on Vercel, which processes limited technical request information needed to deliver and secure the site. Do not put names, addresses, school details, or other personal information into product plans.",
          ]
        : [
            "LaunchPad saves a working copy in this browser. Account data is also stored in Supabase and protected so each user can access only their own records.",
            "Contact-form submissions are stored in Supabase, separately from business plans and account records, so the operator can review and respond to them.",
            "LaunchPad is hosted on Vercel. Do not put names, addresses, school details, or other personal information into product plans or AI messages.",
          ],
    },
    {
      title: "How information is used",
      items: CHILD_DATA_MODE === "local-only"
        ? [
            "Provide calculations, business planning, tracking, device saving, and built-in guidance in this browser.",
            "Respond to contact requests, investigate reported issues, and use feedback to improve LaunchPad.",
            "Deliver and protect the website, investigate failures, and prevent misuse.",
            "Meet legal obligations and respond to valid safety or rights requests.",
          ]
        : [
            "Provide calculations, business planning, tracking, saving, and account features.",
            "Generate requested AI guidance and enforce usage limits.",
            "Respond to contact requests, investigate reported issues, and use feedback to improve LaunchPad.",
            "Protect accounts, investigate failures, and prevent misuse.",
            "Meet legal obligations and respond to valid safety or rights requests.",
          ],
    },
    {
      title: "Retention and deletion",
      paragraphs: [
        CHILD_DATA_MODE === "local-only"
          ? "Browser data remains on the device until it is erased in Settings or cleared through browser controls. The operator does not receive that business-plan data in this release."
          : "Permanent account data is kept until the account owner deletes the account or asks the operator to delete it, unless a longer period is legally required. Inactive anonymous cloud users are scheduled for deletion after 90 days. Browser data remains until it is erased in Settings or cleared through browser controls.",
        CHILD_DATA_MODE === "local-only"
          ? "Erasing device data in Settings removes LaunchPad's saved browser data from that browser. Downloaded exports remain wherever the user saved them."
          : "Deleting an account in Settings permanently removes the Supabase user and the LaunchPad records owned by that user. Downloaded exports and copies held under a service provider's legal obligations may remain outside LaunchPad's control.",
      ],
    },
    {
      title: "Your choices and rights",
      items: CHILD_DATA_MODE === "local-only"
        ? [
            "Export business records before deleting them.",
            "Erase LaunchPad's browser data from Settings.",
            "Ask the operator about hosting records or applicable privacy rights.",
          ]
        : [
            "Use local device saving when cloud account features are not appropriate.",
            "Export business records before deleting them.",
            "Delete an account and its synced data from Settings.",
            "Ask to access, correct, or delete information where applicable law provides that right.",
          ],
    },
    {
      title: "Children and families",
      paragraphs: CHILD_DATA_MODE === "local-only"
        ? [
            "LaunchPad is intended for learning. A parent, guardian, or school should review the service before a child uses it. LaunchPad does not ask children to publish profiles, communicate with strangers, or share personal information.",
            "Cloud accounts and external AI are unavailable in this release. The operator must establish and document the required parental notice and consent process before offering those features to children under 13. See the family guide for current safety guidance.",
          ]
        : [
            "LaunchPad is intended for learning. A parent, guardian, or school should review the service before a child uses an account or AI feature. LaunchPad does not ask children to publish profiles, communicate with strangers, or share personal information.",
            "The operator maintains the documented parental notice and consent process required for this release. See the family guide for current safety guidance.",
          ],
    },
  ],
};

const terms: LegalDocument = {
  title: "Terms of use",
  intro: "These terms set practical rules for using LaunchPad as a learning and business-planning tool.",
  sections: [
    {
      title: "Using LaunchPad",
      paragraphs: [
        "Use LaunchPad only for lawful learning, planning, and business tracking. A parent, guardian, or authorized school representative must review and approve use when required by age or local law.",
        CHILD_DATA_MODE === "local-only"
          ? "Do not disrupt the service, bypass security controls, or use the built-in guidance to support harmful or illegal activity."
          : "Do not try to access another user's data, disrupt the service, bypass security controls, or use the AI features to create harmful or illegal content.",
      ],
    },
    {
      title: CHILD_DATA_MODE === "local-only" ? "Device saving and security" : "Accounts and security",
      paragraphs: CHILD_DATA_MODE === "local-only"
        ? [
            "This release saves LaunchPad records in the browser on this device. Anyone who can use the same browser profile may be able to see them, so use an appropriate device and erase the records in Settings when needed.",
          ]
        : [
            "Keep account credentials private and use an email address you are authorized to access. Tell the operator promptly if you believe an account has been compromised. The service may limit or suspend access needed to protect users or the platform.",
          ],
    },
    {
      title: "Your content",
      paragraphs: [
        "You keep ownership of the product and business information you enter. You give LaunchPad permission to process that information only as needed to provide, secure, and maintain the service.",
        "Do not enter another person's private information unless you have permission and it is necessary. Avoid entering names, addresses, school details, health information, payment card data, or government identifiers.",
      ],
    },
    {
      title: CHILD_DATA_MODE === "local-only" ? "Calculations and built-in guidance" : "Calculations and AI guidance",
      paragraphs: [
        "LaunchPad provides educational estimates, not financial, tax, legal, medical, or safety advice. Check important calculations and decisions with a qualified adult or professional.",
        CHILD_DATA_MODE === "local-only"
          ? "Built-in guidance can be incomplete or wrong. Never rely on it for emergencies, regulated products, food safety, permits, or decisions that could cause harm."
          : "AI output can be incomplete or wrong. Never rely on it for emergencies, regulated products, food safety, permits, or decisions that could cause harm.",
      ],
    },
    {
      title: "Availability and changes",
      paragraphs: [
        "The service may change, pause, or end features to improve safety, reliability, or compliance. Reasonable efforts will be made to protect saved data, but users should export records they cannot afford to lose.",
      ],
    },
    {
      title: "Ending use",
      paragraphs: [
        CHILD_DATA_MODE === "local-only"
          ? "You may stop using LaunchPad at any time. Settings can erase LaunchPad data saved in this browser. Terms may be updated when the service or legal requirements change, with the effective date shown on this page."
          : "You may stop using LaunchPad at any time. Settings includes a permanent account-deletion control. Terms may be updated when the service or legal requirements change, with the effective date shown on this page.",
      ],
    },
  ],
};

const familySafety: LegalDocument = {
  title: "Family safety guide",
  intro: "A short guide for adults helping a young person use LaunchPad safely and thoughtfully.",
  sections: [
    {
      title: "Before a child starts",
      items: CHILD_DATA_MODE === "local-only"
        ? [
            "Review the privacy notice and keep this release in device-only saving mode.",
            "Explain that product ideas should not include a full name, home address, school, phone number, photos, or private financial information.",
            "Supervise any real-world selling activity, payments, deliveries, public events, food handling, or permit decisions.",
          ]
        : [
            "Review the privacy notice and decide whether local saving, a cloud account, and AI features are appropriate.",
            "Use an adult-managed email address when an account is appropriate.",
            "Explain that product ideas should not include a full name, home address, school, phone number, photos, or private financial information.",
            "Supervise any real-world selling activity, payments, deliveries, public events, food handling, or permit decisions.",
          ],
    },
    {
      title: "Understand the AI helper",
      paragraphs: [
        CHILD_DATA_MODE === "local-only"
          ? "This release uses built-in guidance and does not send messages or business-plan context to an external AI provider. The guidance can still be incomplete, so adults should review it before it affects money, customers, safety, or a real business."
          : "The AI helper receives the message and relevant business-plan context needed to answer. It can make mistakes. Adults should review advice before it affects money, customers, safety, or a real business.",
      ],
    },
    {
      title: "Review and remove data",
      paragraphs: [
        CHILD_DATA_MODE === "local-only"
          ? "Open Settings to confirm device-only saving or erase LaunchPad data from this browser. Export business records first if the family wants to keep a copy."
          : "Open Settings to see the saving mode, sign out, erase device data, or permanently delete the current account and all data synced to it. Export business records first if the family wants to keep a copy.",
      ],
    },
    {
      title: "Under age 13",
      paragraphs: [
        CHILD_DATA_MODE === "local-only"
          ? "Cloud accounts and external AI are unavailable in this release. The operator must complete and review any required parental notice or verifiable-consent process before enabling those features for children under 13."
          : "Cloud account and AI use for children under 13 follows the documented compliance decision and parental notice or verifiable-consent process for this release. Adults should still help children use these features safely.",
      ],
    },
  ],
};

function documentFor(pathname: string): LegalDocument {
  if (pathname === "/terms") return terms;
  if (pathname === "/family-safety") return familySafety;
  return privacy;
}

export default function LegalPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const document = documentFor(pathname);

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-white via-[#f4fbfc] to-aqua">
      <header className="border-b border-sky-soft bg-white">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <button type="button" onClick={() => navigate(-1)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-muted-line px-4 text-sm font-bold text-ink hover:bg-aqua">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
          </button>
          <Link to="/" className="flex min-h-11 items-center gap-2 rounded-xl px-2 font-display font-bold text-ink">
            <BrandLogo decorative className="h-8 w-auto sm:h-10" />
            <span className="sr-only sm:not-sr-only">LaunchPad</span>
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="flex items-center gap-3 text-sky-deep">
          <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          <span className="text-sm font-extrabold">Privacy and safety</span>
        </div>
        <h1 className="mt-4 text-4xl font-extrabold text-ink sm:text-5xl">{document.title}</h1>
        <p className="mt-4 max-w-[65ch] text-base leading-relaxed text-muted">{document.intro}</p>
        <p className="mt-3 text-xs font-bold text-muted-soft">Effective {LEGAL_EFFECTIVE_DATE}</p>

        {!legalConfig.hasPublicContact && (
          <aside className="mt-7 rounded-2xl border-2 border-sky-soft bg-white p-4 text-sm leading-relaxed text-muted" role="note">
            <strong className="text-ink">Independent project notice:</strong> LaunchPad is presented as an independent educational project, not as part of another organization. Public contact details are not published on this page.
          </aside>
        )}

        {legalConfig.hasPublicContact && CHILD_DATA_MODE === "local-only" && (
          <aside className="mt-7 rounded-2xl border-2 border-sky-soft bg-white p-4 text-sm leading-relaxed text-muted" role="note">
            <strong className="text-ink">Privacy-first release mode:</strong> LaunchPad currently keeps business plans in this browser and uses built-in guidance. Cloud accounts and external AI are not offered until the operator completes a reviewed parental-consent process.
          </aside>
        )}

        <div className="mt-10 space-y-9">
          {document.sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-2xl font-extrabold text-ink">{section.title}</h2>
              {section.paragraphs?.map((paragraph) => <p key={paragraph} className="mt-3 leading-7 text-muted">{paragraph}</p>)}
              {section.items && (
                <ul className="mt-3 space-y-3 pl-5 text-muted">
                  {section.items.map((item) => <li key={item} className="list-disc pl-1 leading-7">{item}</li>)}
                </ul>
              )}
            </section>
          ))}

          <section className="rounded-3xl border-2 border-sky-soft bg-white p-6 shadow-soft">
            <h2 className="text-2xl font-extrabold text-ink">Contact and questions</h2>
            {legalConfig.hasPublicContact ? (
              <div className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
                {legalConfig.operatorName ? <p><strong className="text-ink">Project operator:</strong> {legalConfig.operatorName}</p> : null}
                {legalConfig.mailingAddress ? <p><strong className="text-ink">Mailing address:</strong> {legalConfig.mailingAddress}</p> : null}
                {legalConfig.contactPhone ? <p><strong className="text-ink">Phone:</strong> {legalConfig.contactPhone}</p> : null}
                <a className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sky-deep underline underline-offset-4" href={`mailto:${legalConfig.contactEmail}`}>
                  {legalConfig.contactEmail} <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            ) : pathname !== "/terms" ? (
              <p className="mt-3 text-sm leading-relaxed text-muted">LaunchPad does not currently publish a dedicated contact channel. Cloud accounts and AI features are active in this release.</p>
            ) : null}
            {pathname === "/terms" ? <ContactForm /> : null}
          </section>
        </div>
      </main>
      <LegalFooter className="mx-auto max-w-3xl px-4 pb-8 sm:px-6" />
    </div>
  );
}
