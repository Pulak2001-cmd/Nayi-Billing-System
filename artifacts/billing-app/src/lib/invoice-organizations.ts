import type { Company, InvoiceOrganization } from '@workspace/api-client-react';
import nayeHaveliLogo from '@/assets/logo.png';
import arindamMondalLogo from '@/assets/arindam-mondal-logo.jpeg';

export type InvoiceIssuer = {
    name: string;
    businessType: string;
    tagline: string;
    address: string;
    state: string;
    gstin: string;
    accountNumber: string;
    ifscCode: string;
    bankName: string;
    logo: string;
    logoBackground: 'dark' | 'light';
    signature?: string | null;
    logoAlt: string;
    primary: string;
    accent: string;
    border: string;
    label: string;
    stripe: string;
    bankBackground: string;
  };

export const INVOICE_ORGANIZATIONS: Record<string, InvoiceIssuer> = {
  naye_haveli: {
    name: 'Naye Haveli',
    businessType: '',
    tagline: '',
    address:
      '50-60/1 Dr. Rejaul Karim M.M.C Market, Berhampore, Murshidabad – 742101',
    state: 'West Bengal',
    gstin: '19XXXXXXXXXXXXXXX',
    accountNumber: '3331 0500 6445',
    ifscCode: 'ICIC0003331',
    bankName: 'ICICI Bank',
    logo: nayeHaveliLogo,
    logoBackground: 'dark',
    logoAlt: 'Naye Haveli',
    primary: '#1a3a2a',
    accent: '#b8860b',
    border: '#c8b99a',
    label: '#5a4a2a',
    stripe: '#faf7f2',
    bankBackground: '#f0f7f3',
  },
  arindam_mondal: {
    name: 'Arindam Mondal',
    businessType: 'Proprietor Firm',
    tagline: 'Govt. Contractor · General Order Supplier',
    address:
      'Stall no 1, Shakti Mandir Market Complex, Near Rabindrasadan opposite to Shakti Mandir Math, Berhampore, 742101',
    state: 'West Bengal',
    gstin: '19BCPPM0790M1ZU',
    accountNumber: '333105002924',
    ifscCode: 'ICIC0003331',
    bankName: 'ICICI Bank',
    logo: arindamMondalLogo,
    logoBackground: 'light',
    logoAlt: 'Arindam Mondal',
    primary: '#082b5c',
    accent: '#ad7c05',
    border: '#c9b681',
    label: '#5b491d',
    stripe: '#fbfaf5',
    bankBackground: '#f2f6fb',
  },
};

export function getInvoiceOrganization(
  organization?: InvoiceOrganization | null,
  company?: Company | null,
): InvoiceIssuer {
  const fallback =
    INVOICE_ORGANIZATIONS[organization ?? 'naye_haveli'] ??
    INVOICE_ORGANIZATIONS.naye_haveli;
  if (!company) return fallback;
  return {
    name: company.name,
    businessType: company.businessType,
    tagline: company.tagline,
    address: company.address,
    state: company.state,
    gstin: company.gstin,
    accountNumber: company.accountNumber,
    ifscCode: company.ifscCode,
    bankName: company.bankName,
    logo: company.logoUrl || fallback.logo,
    logoBackground: company.logoBackground ?? fallback.logoBackground,
    signature: company.signatureUrl,
    logoAlt: company.name,
    primary: company.primaryColor,
    accent: company.accentColor,
    border: '#c8b99a',
    label: '#5a4a2a',
    stripe: '#faf7f2',
    bankBackground: '#f0f7f3',
  };
}