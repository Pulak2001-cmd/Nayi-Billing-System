import { useMemo, useState, type FormEvent } from 'react';
import {
  getListCompaniesQueryKey,
  requestUploadUrl,
  useCreateCompany,
  useListCompanies,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, ImagePlus, Loader2, Plus } from 'lucide-react';
import { Layout } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { getInvoiceOrganization } from '@/lib/invoice-organizations';
import { useAuth } from '@/lib/auth';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function uploadWithProgress(url: string, file: File, onProgress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('Content-Type', file.type);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error('Image upload failed'));
    request.onerror = () => reject(new Error('Image upload failed'));
    request.send(file);
  });
}

function validateImage(file: File | null, label: string) {
  if (!file) return `${label} is required.`;
  if (!IMAGE_TYPES.includes(file.type)) return `${label} must be PNG, JPEG, or WebP.`;
  if (file.size > MAX_IMAGE_BYTES) return `${label} must be smaller than 5 MB.`;
  return null;
}

export default function CompaniesPage() {
  const { data: companies, isLoading, isError } = useListCompanies();
  const createCompany = useCreateCompany();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [logo, setLogo] = useState<File | null>(null);
  const [signature, setSignature] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    address: '',
    gstin: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    invoicePrefix: '',
  });

  const logoPreview = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  const signaturePreview = useMemo(
    () => (signature ? URL.createObjectURL(signature) : null),
    [signature],
  );

  async function upload(file: File, offset: number) {
    const ticket = await requestUploadUrl({
      name: file.name,
      size: file.size,
      contentType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
    });
    await uploadWithProgress(ticket.uploadURL, file, (value) =>
      setProgress(offset + Math.round(value / 2)),
    );
    return ticket.objectPath;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const imageError = validateImage(logo, 'Logo') || validateImage(signature, 'Signature');
    if (imageError) {
      toast({ title: 'Check the images', description: imageError, variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    setProgress(1);
    try {
      const logoPath = await upload(logo!, 0);
      const signaturePath = await upload(signature!, 50);
      await createCompany.mutateAsync({
        data: { ...form, logoPath, signaturePath },
      });
      await queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
      setForm({
        name: '',
        address: '',
        gstin: '',
        accountNumber: '',
        ifscCode: '',
        bankName: '',
        invoicePrefix: '',
      });
      setLogo(null);
      setSignature(null);
      setShowForm(false);
      toast({ title: 'Company added', description: 'It is now available for new invoices.' });
    } catch {
      toast({
        title: 'Could not add company',
        description: 'Check that the company name and invoice prefix are unique, then try again.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
      setProgress(0);
    }
  }

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl md:text-4xl font-serif font-bold">Companies</h1>
            <p className="text-sm text-muted-foreground">Manage invoice issuers and their branding.</p>
          </div>
          {isAdmin && (
            <Button onClick={() => setShowForm((value) => !value)}>
              <Plus className="mr-2 h-4 w-4" />
              {showForm ? 'Close form' : 'Add company'}
            </Button>
          )}
        </div>

        {isAdmin && showForm && (
          <Card>
            <CardHeader><CardTitle className="font-serif">New company</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    ['name', 'Company Name'],
                    ['gstin', 'GST / GSTIN'],
                    ['accountNumber', 'Bank Account Number'],
                    ['ifscCode', 'IFSC'],
                    ['bankName', 'Bank Name'],
                    ['invoicePrefix', 'Invoice Number Prefix'],
                  ].map(([key, label]) => (
                    <div className="space-y-2" key={key}>
                      <Label htmlFor={key}>{label} *</Label>
                      <Input
                        id={key}
                        required
                        value={form[key as keyof typeof form]}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, [key]: event.target.value }))
                        }
                        className={key === 'invoicePrefix' ? 'uppercase' : ''}
                      />
                    </div>
                  ))}
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="address">Address *</Label>
                    <textarea
                      id="address"
                      required
                      value={form.address}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, address: event.target.value }))
                      }
                      className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                    />
                  </div>
                  {[
                    ['logo', 'Logo', logoPreview, setLogo],
                    ['signature', 'Signature', signaturePreview, setSignature],
                  ].map(([id, label, preview, setter]) => (
                    <div className="space-y-2" key={id as string}>
                      <Label htmlFor={id as string}>{label as string} *</Label>
                      <label className="flex min-h-32 cursor-pointer items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-4">
                        {preview ? (
                          <img src={preview as string} alt={`${label} preview`} className="h-24 max-w-full object-contain" />
                        ) : (
                          <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                            <ImagePlus className="h-6 w-6" /> PNG, JPEG or WebP · max 5 MB
                          </span>
                        )}
                        <input
                          id={id as string}
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp"
                          className="sr-only"
                          onChange={(event) =>
                            (setter as (value: File | null) => void)(event.target.files?.[0] || null)
                          }
                        />
                      </label>
                    </div>
                  ))}
                </div>
                {submitting && <Progress value={progress} />}
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save company
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Loading companies…</div>
        ) : isError ? (
          <div className="py-12 text-center text-destructive">Companies could not be loaded.</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {companies?.map((company) => {
              const issuer = getInvoiceOrganization(company.key, company);
              return (
                <Card key={company.key}>
                  <CardContent className="flex gap-4 p-5">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border bg-white p-2">
                      {issuer.logo ? <img src={issuer.logo} alt={company.name} className="max-h-full max-w-full object-contain" /> : <Building2 />}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-serif text-xl font-bold">{company.name}</h2>
                      <p className="text-sm text-muted-foreground">{company.address}</p>
                      <p className="text-sm"><span className="font-medium">GST:</span> {company.gstin}</p>
                      <p className="text-sm"><span className="font-medium">Bank:</span> {company.bankName} · {company.accountNumber}</p>
                      <p className="text-sm"><span className="font-medium">IFSC:</span> {company.ifscCode}</p>
                      <p className="text-sm"><span className="font-medium">Invoice prefix:</span> {company.invoicePrefix}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}