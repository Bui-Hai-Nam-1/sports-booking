
import { useCallback, useRef, useState } from 'react';

interface MutationOptions<TOutput, TInput> {
  mutationFn: (input: TInput) => Promise<TOutput>;
  onSuccess?: (data: TOutput, input: TInput) => void;
  onError?: (error: unknown, input: TInput) => void;
}

interface MutationResult<TOutput, TInput> {
  mutate: (input: TInput) => Promise<TOutput | undefined>;
  isPending: boolean;
  error: string | null;
  result: TOutput | null;
  reset: () => void;
}

export function useMutation<TOutput, TInput = void>(
  options: MutationOptions<TOutput, TInput>,
): MutationResult<TOutput, TInput> {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TOutput | null>(null);
  const pendingRef = useRef(false);

  const mutate = useCallback(
    async (input: TInput): Promise<TOutput | undefined> => {
      if (pendingRef.current) return undefined;

      pendingRef.current = true;
      setIsPending(true);
      setError(null);

      try {
        const data = await options.mutationFn(input);
        setResult(data);
        options.onSuccess?.(data, input);
        return data;
      } catch (reason) {
        const message =
          reason instanceof Error ? reason.message : 'Thao tác thất bại.';
        setError(message);
        options.onError?.(reason, input);
        throw reason;
      } finally {
        pendingRef.current = false;
        setIsPending(false);
      }
    },
    [options],
  );

  const reset = useCallback(() => {
    setError(null);
    setResult(null);
  }, []);

  return { mutate, isPending, error, result, reset };
}
