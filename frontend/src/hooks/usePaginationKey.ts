import { useState, type SetStateAction } from "react";

export function usePaginationKey(key: string) {
  const [state, setState] = useState({ key, page: 1 });
  return {
    page: state.key === key ? state.page : 1,
    setPage: (next: SetStateAction<number>) =>
      setState((previous) => ({
        key,
        page: typeof next === "function"
          ? next(previous.key === key ? previous.page : 1)
          : next,
      })),
  };
}
