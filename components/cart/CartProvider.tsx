"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  getProduct,
  products,
  type Product,
  type ProductId,
} from "@/data/products";

export type CartItem = {
  id: ProductId;
  quantity: number;
};

type CartContextValue = {
  items: CartItem[];
  totalItems: number;
  totalPrice: number;
  isOpen: boolean;
  addItem: (id: ProductId) => void;
  setQuantity: (id: ProductId, quantity: number) => void;
  removeItem: (id: ProductId) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
};

const STORAGE_KEY = "cuk-cart-v1";
const MAX_QUANTITY = 99;
const EMPTY_CART: CartItem[] = [];

const CartContext = createContext<CartContextValue | null>(null);
const listeners = new Set<() => void>();

let cachedCart: CartItem[] | null = null;

function isProductId(value: unknown): value is ProductId {
  return products.some((product) => product.id === value);
}

function readStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.flatMap((entry): CartItem[] => {
      if (typeof entry !== "object" || entry === null) return [];

      const { id, quantity } = entry as { id?: unknown; quantity?: unknown };
      if (!isProductId(id) || typeof quantity !== "number") return [];

      const rounded = Math.floor(quantity);
      if (rounded < 1) return [];

      return [{ id, quantity: Math.min(rounded, MAX_QUANTITY) }];
    });
  } catch {
    return [];
  }
}

function getSnapshot(): CartItem[] {
  if (cachedCart === null) {
    cachedCart = readStoredCart();
  }

  return cachedCart;
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_CART;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function updateCart(updater: (current: CartItem[]) => CartItem[]) {
  cachedCart = updater(getSnapshot());

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedCart));
  } catch {
    // Storage can be unavailable; the in-memory store still works.
  }

  listeners.forEach((listener) => listener());
}

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [isOpen, setIsOpen] = useState(false);

  const addItem = useCallback((id: ProductId) => {
    updateCart((current) => {
      const existing = current.find((item) => item.id === id);
      if (!existing) return [...current, { id, quantity: 1 }];

      return current.map((item) =>
        item.id === id
          ? { ...item, quantity: Math.min(item.quantity + 1, MAX_QUANTITY) }
          : item,
      );
    });
  }, []);

  const setQuantity = useCallback((id: ProductId, quantity: number) => {
    updateCart((current) => {
      if (quantity < 1) return current.filter((item) => item.id !== id);

      return current.map((item) =>
        item.id === id
          ? { ...item, quantity: Math.min(quantity, MAX_QUANTITY) }
          : item,
      );
    });
  }, []);

  const removeItem = useCallback((id: ProductId) => {
    updateCart((current) => current.filter((item) => item.id !== id));
  }, []);

  const clearCart = useCallback(() => {
    updateCart(() => []);
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const value = useMemo<CartContextValue>(() => {
    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalPrice = items.reduce(
      (sum, item) => sum + getProduct(item.id).price * item.quantity,
      0,
    );

    return {
      items,
      totalItems,
      totalPrice,
      isOpen,
      addItem,
      setQuantity,
      removeItem,
      clearCart,
      openCart,
      closeCart,
    };
  }, [
    items,
    isOpen,
    addItem,
    setQuantity,
    removeItem,
    clearCart,
    openCart,
    closeCart,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }

  return context;
}

export function getCartProduct(id: ProductId): Product {
  return getProduct(id);
}
