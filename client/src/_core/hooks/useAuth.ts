import { trpc } from "@/lib/trpc";
import { useQueryClient } from "@tanstack/react-query";

export function useAuth() {
  const queryClient = useQueryClient();
  const { data: userRaw, isLoading } = trpc.auth.me.useQuery();
  const logoutMutation = trpc.auth.logout.useMutation();

  const user = userRaw
    ? {
        ...userRaw,
        name: userRaw.username,
      }
    : null;

  const logout = async () => {
    await logoutMutation.mutateAsync();
    queryClient.invalidateQueries();
    window.location.reload();
  };

  return {
    loading: isLoading,
    user,
    logout,
  };
}
