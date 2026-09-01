import { useState, type FormEvent } from 'react';
import {
  getListAdminUsersQueryKey,
  useCreateUser,
  useListAdminUsers,
  useListCompanies,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { ArrowLeft, Check, KeyRound, Loader2, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { Layout } from '@/components/layout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';

export default function AdminUsersPage() {
  const { user } = useAuth();
  const { data: companies = [], isLoading: companiesLoading } = useListCompanies();
  const { data: users = [], isLoading: usersLoading } = useListAdminUsers({
    query: { queryKey: getListAdminUsersQueryKey(), enabled: user?.role === 'admin' },
  });
  const createUser = useCreateUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [selectedCompanyKeys, setSelectedCompanyKeys] = useState<string[]>([]);

  function toggleCompany(key: string, checked: boolean) {
    setSelectedCompanyKeys((current) =>
      checked ? [...current, key] : current.filter((item) => item !== key),
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await createUser.mutateAsync({
        data: { username, password, companyKeys: selectedCompanyKeys },
      });
      await queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
      setUsername('');
      setPassword('');
      setSelectedCompanyKeys([]);
      toast({ title: 'User created', description: 'The new user can now sign in.' });
    } catch (error) {
      toast({
        title: 'Could not create user',
        description: error instanceof Error ? error.message : 'Please check the username and password.',
        variant: 'destructive',
      });
    }
  }

  if (user?.role !== 'admin') {
    return (
      <Layout>
        <div className="p-6 text-center">
          <h1 className="font-serif text-3xl font-bold">Administrator access required</h1>
          <p className="mt-2 text-muted-foreground">This panel is only available to administrators.</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 md:p-8 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Link href="/">
              <Button variant="outline" size="icon" aria-label="Back to dashboard">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl md:text-4xl font-serif font-bold">Admin Panel</h1>
              <p className="text-sm text-muted-foreground">
                Create users and control which issuing companies they can use.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="w-fit gap-1.5 px-3 py-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Administrator
          </Badge>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif">
                <UserPlus className="h-5 w-5 text-primary" />
                Create new user
              </CardTitle>
              <CardDescription>
                Assign one or more companies. Leave all unchecked to create a user without invoice access.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="new-username">Username</Label>
                  <Input
                    id="new-username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    pattern="[A-Za-z0-9._-]+"
                    minLength={3}
                    maxLength={80}
                    autoComplete="off"
                    required
                  />
                  <p className="text-xs text-muted-foreground">3–80 letters, numbers, dots, dashes, or underscores.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-password">Password</Label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="new-password"
                      type="password"
                      className="pl-9"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">At least 8 characters.</p>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Company access</Label>
                    <span className="text-xs text-muted-foreground">
                      {selectedCompanyKeys.length} selected
                    </span>
                  </div>
                  {companiesLoading ? (
                    <p className="text-sm text-muted-foreground">Loading companies…</p>
                  ) : companies.length === 0 ? (
                    <Alert>
                      <AlertDescription>No companies are available yet.</AlertDescription>
                    </Alert>
                  ) : (
                    <div className="space-y-2 rounded-lg border p-3">
                      {companies.map((company) => (
                        <label
                          key={company.key}
                          className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-muted/50"
                        >
                          <Checkbox
                            checked={selectedCompanyKeys.includes(company.key)}
                            onCheckedChange={(checked) => toggleCompany(company.key, checked === true)}
                            aria-label={`Give access to ${company.name}`}
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">{company.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{company.invoicePrefix}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
                <Button type="submit" className="w-full" disabled={createUser.isPending || companiesLoading}>
                  {createUser.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                  Create user
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif">
                <Users className="h-5 w-5 text-primary" />
                Platform users
              </CardTitle>
              <CardDescription>
                Administrators have access to every company, including companies added later.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {usersLoading ? (
                <div className="py-12 text-center text-muted-foreground">Loading users…</div>
              ) : users.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">No users found.</div>
              ) : (
                <div className="space-y-3">
                  {users.map((platformUser) => (
                    <div key={platformUser.id} className="rounded-lg border p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-medium">{platformUser.username}</p>
                          <p className="text-xs text-muted-foreground">
                            {platformUser.role === 'admin' ? 'Full platform access' : `${platformUser.companies.length} compan${platformUser.companies.length === 1 ? 'y' : 'ies'} assigned`}
                          </p>
                        </div>
                        <Badge variant={platformUser.role === 'admin' ? 'default' : 'outline'}>
                          {platformUser.role === 'admin' ? 'Admin' : 'User'}
                        </Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {platformUser.role === 'admin' ? (
                          <Badge variant="secondary" className="gap-1">
                            <Check className="h-3 w-3" /> All companies
                          </Badge>
                        ) : platformUser.companies.length > 0 ? (
                          platformUser.companies.map((company) => (
                            <Badge key={company.key} variant="secondary">{company.name}</Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">No company access</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}