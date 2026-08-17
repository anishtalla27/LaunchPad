// Legal identity and contact details must be configured by the actual operator.
// Never infer an affiliation from the app's audience, hosting account, or users.
const operatorName = import.meta.env.VITE_LEGAL_OPERATOR_NAME?.trim() || "";
const contactEmail = import.meta.env.VITE_LEGAL_CONTACT_EMAIL?.trim() || "";
const mailingAddress = import.meta.env.VITE_LEGAL_MAILING_ADDRESS?.trim() || "";
const contactPhone = import.meta.env.VITE_LEGAL_CONTACT_PHONE?.trim() || "";

export const legalConfig = {
  operatorName,
  contactEmail,
  mailingAddress,
  contactPhone,
  hasPublicContact: Boolean(contactEmail),
};

export const LEGAL_EFFECTIVE_DATE = "August 16, 2026";
