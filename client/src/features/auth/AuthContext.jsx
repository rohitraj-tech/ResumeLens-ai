import { createContext, useContext } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authRequest } from './authApi';

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const client = useQueryClient();
  const session = useQuery({
    queryKey: ['session'],
    queryFn: () => authRequest('session/status'),
    retry: false,
    staleTime: 30_000
  });
  const authenticate = useMutation({
    mutationFn: ({ action, values }) => authRequest(action, values),
    onMutate: () => client.cancelQueries({ queryKey: ['session'] }),
    onSuccess: (data) => client.setQueryData(['session'], data)
  });
  const logout = useMutation({
    mutationFn: () => authRequest('logout', {}),
    onSuccess: () => {
      client.clear();
      client.setQueryData(['session'], null);
    }
  });
  return (
    <AuthContext.Provider value={{ session, authenticate, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  return useContext(AuthContext);
}
