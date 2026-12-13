import { createContext } from "react";
import type { Dataset, Product } from "./types";

export type DataState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: Dataset; byId: Map<string, Product>; companies: string[] };

export const DataContext = createContext<DataState>({ status: "loading" });

export type CompareState = {
  ids: string[];
  toggle: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  max: number;
};

export const CompareContext = createContext<CompareState>({ ids: [], toggle: () => {}, remove: () => {}, clear: () => {}, max: 4 });
