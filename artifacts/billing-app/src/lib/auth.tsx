import { createContext, useContext, type ReactNode } from 'react';
import {
  getGetCurrentUserQueryKey,
  useGetCurrentUser,
  useLogin,
  useLogout,
} from '@workspace/api-client-react';
import type { AuthUser } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const currentUser = useGetCurrentUser({
    query: { queryKey: getGetCurrentUserQueryKey(), retry: false },
  });
  const loginMutation = useLogin();
  const logoutMutation = useLogout();

  const login = async (username: string, password: string) => {
    const user = await loginMutation.mutateAsync({
      data: { username, password },
    });
    queryClient.setQueryData(getGetCurrentUserQueryKey(), user);
    return user;
  };

  const logout = async () => {
    await logoutMutation.mutateAsync();
    queryClient.clear();
  };

  return (
    <AuthContext.Provider
      value={{
        user: currentUser.data ?? null,
        isLoading: currentUser.isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}