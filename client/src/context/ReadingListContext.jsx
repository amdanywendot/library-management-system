import { createContext } from 'react';

export const ReadingListContext = createContext(null);

export function ReadingListProvider({ children }) {
  return children ?? null;
}
