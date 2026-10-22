import type { CSSProperties, ReactNode } from 'react';
import type { Invoice } from '@workspace/api-client-react';
import { numberToIndianWords } from '@/lib/number-to-words';
import signatureImg from '@/assets/signature.png';
import { getInvoiceOrganization } from '@/lib/invoice-organizations';
import { formatQuantity, getGstBreakdown } from '@/lib/gst';

interface InvoiceDocumentProps {
  invoice: Invoice;
  id?: string;
  className?: string;
}

export function InvoiceDocument({
  invoice,
  id = 'invoice-content',
  className,
}: InvoiceDocumentProps) {
  const issuer = getInvoiceOrganization(invoice.organization, invoice.company);
  const gold = issuer.accent;
  const green = issuer.primary;
  const border = issuer.border;
  const labelC = issuer.label;
  const stripe = issuer.stripe;
  const isArindamMondal = invoice.organization === 'arindam_mondal';
  const subtotal = invoice.items.reduce((sum, item) => sum + item.amount, 0);
  const gstBreakdown = getGstBreakdown(subtotal, invoice.gstOption);

  return (
    <div
      id={id}
      className={className}
      style={{
        background: '#ffffff',
        fontFamily: "'Times New Roman', Georgia, serif",
        maxWidth: 860,
        minWidth: 640,
        margin: '0 auto',
        boxShadow: '0 8px 32px rgba(26,58,42,0.13)',
        border: `1.5px solid ${border}`,
        borderRadius: 2,
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', height: 6 }}>
        <div style={{ flex: 1, background: gold }} />
        <div style={{ flex: 3, background: green }} />
        <div style={{ flex: 1, background: gold }} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '18px 28px 14px', background: '#fff', borderBottom: `1.5px solid ${border}` }}>
        <div style={{ background: issuer.logoBackground === 'light' ? '#fff' : '#111', padding: 6, borderRadius: 6, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.18)', border: issuer.logoBackground === 'light' ? `1px solid ${border}` : undefined, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
          <img
            src={issuer.logo}
            alt={issuer.logoAlt}
            style={{
              height: isArindamMondal ? 82 : 60,
              width: isArindamMondal ? 82 : 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        </div>

        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 24, fontWeight: 900, color: green, letterSpacing: 3, textTransform: 'uppercase', lineHeight: 1 }}>
            {issuer.name}
          </div>
          <div style={{ width: 48, height: 2, background: gold, margin: '5px 0 6px' }} />
          {(issuer.businessType || issuer.tagline) && (
            <div style={{ fontSize: 9.5, fontWeight: 700, color: gold, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 3 }}>
              {[issuer.businessType, issuer.tagline].filter(Boolean).join(' · ')}
            </div>
          )}
          <div style={{ fontSize: 10.5, color: '#666', lineHeight: 1.6 }}>
            {issuer.address}<br />
            State: {issuer.state} &nbsp;|&nbsp; GSTIN: {issuer.gstin}
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{
            display: 'inline-block',
            background: green, color: '#fff',
            fontSize: 13, fontWeight: 800, letterSpacing: 2,
            textTransform: 'uppercase',
            padding: '5px 14px', borderRadius: 3,
            marginBottom: 10,
          }}>
            TAX INVOICE
          </div>
          <div style={{ fontSize: 11.5, color: '#333', lineHeight: 1.8 }}>
            <div><span style={{ color: '#888', fontWeight: 600 }}>Invoice No. </span><span style={{ fontWeight: 800, color: green }}>{invoice.invoiceNumber}</span></div>
            <div><span style={{ color: '#888', fontWeight: 600 }}>Date&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span><span style={{ fontWeight: 700 }}>{invoice.dated}</span></div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: `1.5px solid ${border}` }}>
        <div style={{ padding: '13px 22px', borderRight: `1px solid ${border}` }}>
          <SLabel color={green}>Invoice Details</SLabel>
          <MetaRow label="Invoice No." value={invoice.invoiceNumber} gold={gold} />
          <MetaRow label="Date" value={invoice.dated} gold={gold} />
          <MetaRow label="Mode of Payment" value={invoice.modeOfPayment || '—'} gold={gold} />
          <MetaRow label="State Code" value="19" gold={gold} />
          <MetaRow label="Delivery Note" value="—" gold={gold} />
        </div>
        <div style={{ padding: '13px 22px' }}>
          <SLabel color={green}>Consignee (Ship To)</SLabel>
          <PartyBlock name={invoice.consigneeName} address={invoice.consigneeAddress} state={invoice.consigneeState} pin={invoice.consigneePin} green={green} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: `1.5px solid ${border}` }}>
        <div style={{ padding: '13px 22px', borderRight: `1px solid ${border}` }}>
          <SLabel color={green}>Buyer's Order</SLabel>
          <MetaRow label="Order No." value={invoice.buyerOrderNo || '—'} gold={gold} />
          <MetaRow label="Order Date" value={invoice.buyerOrderDate || '—'} gold={gold} />
        </div>
        <div style={{ padding: '13px 22px' }}>
          <SLabel color={green}>Buyer (Bill To)</SLabel>
          <PartyBlock name={invoice.buyerName} address={invoice.buyerAddress} state={invoice.buyerState} pin={invoice.buyerPin} green={green} />
        </div>
      </div>

      {(invoice.purpose || invoice.termsOfDelivery) && (
        <div style={{ padding: '8px 22px', borderBottom: `1.5px solid ${border}`, background: stripe, fontSize: 11.5 }}>
          <span style={{ fontWeight: 700, color: labelC }}>Purpose / Terms of Delivery: </span>
          <span style={{ color: '#333' }}>{invoice.purpose || invoice.termsOfDelivery}</span>
        </div>
      )}

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
        <thead>
          <tr style={{ background: green, color: '#fff' }}>
            <Th align="center" w={34}>Sl.</Th>
            <Th align="left">Description of Goods and Services</Th>
            <Th align="center" w={62}>HSN/SAC</Th>
            <Th align="right" w={80}>Quantity</Th>
            <Th align="right" w={88}>Rate (₹)</Th>
            <Th align="center" w={50}>Per</Th>
            <Th align="right" w={108}>Amount (₹)</Th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, idx) => (
            <tr key={item.id} style={{ background: idx % 2 === 0 ? '#fff' : stripe, borderBottom: `1px solid ${border}` }}>
              <Td align="center" style={{ color: gold, fontWeight: 800 }}>{idx + 1}</Td>
              <Td align="left" style={{ fontWeight: 600 }}>{item.description}</Td>
              <Td align="center" style={{ fontFamily: 'monospace', fontSize: 11 }}>{item.hsnSac || ''}</Td>
              <Td align="right">{formatQuantity(item.quantity)}</Td>
              <Td align="right">{item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
              <Td align="center">{item.unit}</Td>
              <Td align="right" style={{ fontWeight: 700 }}>{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Td>
            </tr>
          ))}
          {invoice.gstOption !== 'none' && (
            <tr style={{ borderBottom: `1px solid ${border}` }}>
              <td colSpan={6} style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>SUBTOTAL</td>
              <td style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>
                ₹{gstBreakdown.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </td>
            </tr>
          )}
          {invoice.gstOption === 'split_18' && (
            <>
              <tr style={{ borderBottom: `1px solid ${border}`, background: stripe }}>
                <td colSpan={6} style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>CGST @ 9%</td>
                <td style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>
                  ₹{gstBreakdown.cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr style={{ borderBottom: `1px solid ${border}` }}>
                <td colSpan={6} style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>SGST @ 9%</td>
                <td style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>
                  ₹{gstBreakdown.sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </>
          )}
          {invoice.gstOption === 'flat_18' && (
            <tr style={{ borderBottom: `1px solid ${border}`, background: stripe }}>
              <td colSpan={6} style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>GST @ 18%</td>
              <td style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>
                ₹{gstBreakdown.flatGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </td>
            </tr>
          )}
          {invoice.gstOption === 'igst_18' && (
            <tr style={{ borderBottom: `1px solid ${border}`, background: stripe }}>
              <td colSpan={6} style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>IGST @ 18%</td>
              <td style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 700 }}>
                ₹{gstBreakdown.igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </td>
            </tr>
          )}
          <tr style={{ background: green, color: '#fff' }}>
            <td colSpan={6} style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, fontSize: 12, letterSpacing: 1 }}>TOTAL</td>
            <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 900, fontSize: 15, color: '#ffd700', letterSpacing: 0.5 }}>
              ₹{invoice.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </td>
          </tr>
        </tbody>
      </table>

      <div style={{ padding: '10px 22px', borderBottom: `1.5px solid ${border}`, background: stripe, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2, color: labelC, marginBottom: 3 }}>Amount Chargeable (in words)</div>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#1a1a1a' }}>{numberToIndianWords(invoice.totalAmount)}</div>
        </div>
        <div style={{ fontSize: 10, color: '#aaa', fontStyle: 'italic' }}>E. &amp; O.E</div>
      </div>

      <div style={{ padding: '6px 22px', borderBottom: `1.5px solid ${border}`, fontSize: 11, background: '#fff' }}>
        <span style={{ fontWeight: 700, color: labelC }}>Tax Amount (in words): </span>
        <span style={{ color: '#555' }}>
          {gstBreakdown.tax === 0 ? 'NIL' : numberToIndianWords(gstBreakdown.tax)}
        </span>
      </div>

      <div style={{ borderBottom: `1.5px solid ${border}`, background: issuer.bankBackground }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 22px',
          background: green,
          color: '#fff',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="10" width="18" height="11" rx="1"/><path d="M7 10V7"/><path d="M12 10V7"/><path d="M17 10V7"/>
            <path d="M3 10l9-7 9 7"/>
          </svg>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase' }}>
            Bank Details — Payment Information
          </span>
        </div>

        <div style={{ padding: '12px 22px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px 24px' }}>
          <div style={{
            gridColumn: '1 / -1',
            background: '#fff',
            border: `1.5px solid ${border}`,
            borderLeft: `4px solid ${green}`,
            borderRadius: 4,
            padding: '8px 14px',
            display: 'flex', alignItems: 'center', gap: 24,
          }}>
            <div>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color: '#888', marginBottom: 2 }}>Account Number</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: green, letterSpacing: 3, fontFamily: "'Courier New', monospace" }}>
                {issuer.accountNumber}
              </div>
            </div>
            <div style={{ borderLeft: `1px solid ${border}`, paddingLeft: 24 }}>
                <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color: '#888', marginBottom: 2 }}>IFSC Code</div>
              <div style={{ fontSize: 17, fontWeight: 800, color: '#b8860b', letterSpacing: 2, fontFamily: "'Courier New', monospace" }}>
                {issuer.ifscCode}
              </div>
            </div>
          </div>

          <BankCell label="Bank Name" value={issuer.bankName} green={green} />
          <BankCell label="Branch" value="Berhampore – Tagore Road Branch" green={green} />
          <BankCell label="Account Type" value="Current Account" green={green} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
        <div style={{ padding: '14px 22px', borderRight: `1px solid ${border}` }}>
          <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1.5, color: green, marginBottom: 7, borderBottom: `1px solid ${border}`, paddingBottom: 5 }}>Declaration</div>
          <p style={{ fontSize: 11, color: '#666', lineHeight: 1.75, margin: 0 }}>
            We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
          </p>
        </div>
        <div style={{ padding: '14px 22px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: green, letterSpacing: 1 }}>for {issuer.name.toUpperCase()}</div>
          <img src={issuer.signature || signatureImg} alt="Signature" style={{ height: 58, objectFit: 'contain', maxWidth: 160, margin: '8px 0 4px' }} />
          <div style={{ borderTop: `2px solid ${green}`, paddingTop: 6, textAlign: 'right', width: '100%' }}>
            <div style={{ fontWeight: 800, fontSize: 12, color: '#111', letterSpacing: 0.5 }}>Authorised Signatory</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', height: 4 }}>
        <div style={{ flex: 1, background: gold }} />
        <div style={{ flex: 3, background: green }} />
        <div style={{ flex: 1, background: gold }} />
      </div>
      <div style={{ textAlign: 'center', padding: '5px 0', fontSize: 9.5, color: '#aaa', letterSpacing: 1.5, background: stripe, textTransform: 'uppercase' }}>
        This is a Computer Generated Invoice
      </div>
    </div>
  );
}

function SLabel({ children, color }: { children: ReactNode; color: string }) {
  return (
    <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color, marginBottom: 8, borderBottom: '1px solid #e0d4c0', paddingBottom: 4 }}>
      {children}
    </div>
  );
}

function MetaRow({ label, value, gold }: { label: string; value: string; gold: string }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 4, fontSize: 12 }}>
      <span style={{ fontWeight: 600, color: '#555', minWidth: 118, flexShrink: 0 }}>{label}</span>
      <span style={{ color: '#111' }}>{value}</span>
    </div>
  );
}

function PartyBlock({
  name,
  address,
  state,
  pin,
  green,
}: {
  name?: string | null;
  address?: string | null;
  state?: string | null;
  pin?: string | null;
  green: string;
}) {
  return (
    <div style={{ fontSize: 12, lineHeight: 1.65 }}>
      <div style={{ fontWeight: 800, fontSize: 13, color: green }}>{name || '—'}</div>
      {address && address.split(/,\s*/).map((line, i) => (
        <div key={i} style={{ color: '#444' }}>{line}</div>
      ))}
      {(state || pin) && (
        <div style={{ color: '#666' }}>
          {state && `State: ${state}`}{state && pin && '  |  '}{pin && `PIN – ${pin}`}
        </div>
      )}
    </div>
  );
}

function Th({
  children,
  align = 'left',
  w,
}: {
  children: ReactNode;
  align?: CSSProperties['textAlign'];
  w?: number;
}) {
  return (
    <th style={{ padding: '9px 10px', textAlign: align, fontWeight: 700, fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', width: w ? `${w}px` : undefined, borderRight: '1px solid rgba(255,255,255,0.15)' }}>
      {children}
    </th>
  );
}

function Td({
  children,
  align = 'left',
  style = {},
}: {
  children: ReactNode;
  align?: CSSProperties['textAlign'];
  style?: CSSProperties;
}) {
  return (
    <td style={{ padding: '8px 10px', textAlign: align, borderRight: '1px solid #e0d4c0', ...style }}>
      {children}
    </td>
  );
}

function BankCell({ label, value, green }: { label: string; value: string; green: string }) {
  return (
    <div style={{
      background: '#fff',
      border: '1px solid #ddd',
      borderRadius: 4,
      padding: '7px 12px',
    }}>
      <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2, color: '#999', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 12, fontWeight: 700, color: green }}>{value}</div>
    </div>
  );
}