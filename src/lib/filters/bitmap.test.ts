import { describe, expect, it } from "vitest";
import {
  and,
  andNot,
  full,
  fromBase64,
  get,
  indicesOf,
  make,
  or,
  popcount,
  popcountAnd,
  set,
  toBase64,
} from "./bitmap";

describe("bitmap", () => {
  it("set/get/popcount agree on a tiny bitmap", () => {
    const bm = make(20);
    set(bm, 0);
    set(bm, 7);
    set(bm, 8);
    set(bm, 19);
    expect(get(bm, 0)).toBe(true);
    expect(get(bm, 7)).toBe(true);
    expect(get(bm, 8)).toBe(true);
    expect(get(bm, 19)).toBe(true);
    expect(get(bm, 5)).toBe(false);
    expect(popcount(bm)).toBe(4);
    expect(indicesOf(bm, 20)).toEqual([0, 7, 8, 19]);
  });

  it("or/and/andNot/popcountAnd implement the obvious set ops", () => {
    const a = make(10);
    const b = make(10);
    [1, 2, 3].forEach((i) => set(a, i));
    [3, 4, 5].forEach((i) => set(b, i));
    expect(indicesOf(or(a, b), 10)).toEqual([1, 2, 3, 4, 5]);
    expect(indicesOf(and(a, b), 10)).toEqual([3]);
    expect(indicesOf(andNot(a, b), 10)).toEqual([1, 2]);
    expect(popcountAnd(a, b)).toBe(1);
  });

  it("full(size) sets exactly `size` bits, no overflow", () => {
    const bm = full(20);
    expect(popcount(bm)).toBe(20);
    // The byte holding bit 19 should not have bits 20..23 set.
    expect(bm[2] & 0xf0).toBe(0);
  });

  it("base64 round-trip preserves all bits", () => {
    const bm = make(100);
    [0, 1, 7, 8, 15, 63, 64, 99].forEach((i) => set(bm, i));
    const restored = fromBase64(toBase64(bm), 100);
    expect(Array.from(restored)).toEqual(Array.from(bm));
  });
});
