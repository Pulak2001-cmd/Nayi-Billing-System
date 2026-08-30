import type { InvoiceOrganization } from '@workspace/api-client-react';
import nayeHaveliLogo from '@/assets/logo.png';
import arindamMondalLogo from '@/assets/arindam-mondal-logo.jpeg';

export const INVOICE_ORGANIZATIONS: Record<
  InvoiceOrganization,
  {
    name: string;
    businessType: string;
    tagline: string;
    address: string;
    state: string;
    gstin: string;
    accountNumber: string;
    ifscCode: string;
    logo: string;
    logoAlt: string;
    primary: string;
    accent: string;
    border: string;
    label: string;
    stripe: string;
    bankBackground: string;
  }
> = {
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
    logo: nayeHaveliLogo,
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
    logo: arindamMondalLogo,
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
) {
  return INVOICE_ORGANIZATIONS[organization ?? 'naye_haveli'];
}