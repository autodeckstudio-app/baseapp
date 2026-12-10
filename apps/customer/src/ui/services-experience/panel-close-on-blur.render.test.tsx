// The cart, detail and compare panels are modal <dialog>s that close only on unmount. Visited tabs stay mounted, so when
// a panel button navigates away (Proceed, Sign in to book, Choose your car) the hidden dialog stayed open as a modal and
// made the next screen (booking, payment, login) unclickable. Leaving the Services screen must close the panel and keep
// the cart as it is.
import React from 'react';
import { it, expect, vi, beforeEach } from 'vitest';
import { act, create } from 'react-test-renderer';
import fs from 'node:fs';
import path from 'node:path';
const h = vi.hoisted(() => ({ runtime: null as any, focus: null as null | (() => void | (() => void)) }));
vi.mock('expo-router', async (orig) => ({ ...(await orig<object>()), useFocusEffect: (cb: () => void | (() => void)) => { h.focus = cb; } }));
vi.mock('./runtime', () => ({ useExperienceRuntime: () => h.runtime }));
vi.mock('./LiveExtras', () => ({ LiveExtras: () => null }));
vi.mock('./LiveCartReview', () => ({ LiveCartReview: () => React.createElement('cart-review') }));
vi.mock('expo-asset', () => ({ Asset: { fromModule: (x: any) => ({ uri: x }) } }));
import { ExperienceView } from './ExperienceView';

const rows = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../test/fixtures/service-menu-20261122.json'), 'utf8')).services;
const cart = { ids: [rows[0].id], state: { selected: [rows[0]], crossBay: false, invalidSelection: false, scopeIssue: null }, toggle: vi.fn(), remove: vi.fn(), clear: vi.fn() };
beforeEach(() => {
  cart.toggle.mockClear(); cart.remove.mockClear(); cart.clear.mockClear(); h.focus = null;
  h.runtime = { services: rows, original: rows, theme: 'night', path: { home: 'washing' }, eligible: () => true, price: () => '', priceLabel: () => '', cart, onOpen: vi.fn(), onPath: vi.fn(), selection: { scope: 'private' }, pricingVehicle: { category: 'sedan' }, onHelp: vi.fn(), onCoordinate: vi.fn(), onBookSelection: vi.fn(), onChooseCar: vi.fn(), refreshError: false, onRefresh: vi.fn() };
  vi.stubGlobal('document', { activeElement: null });
  vi.stubGlobal('HTMLElement', class {});
});
async function mountFocused() {
  let view: any; await act(async () => { view = create(<ExperienceView />); });
  let blur: void | (() => void) = undefined;
  await act(async () => { blur = h.focus?.(); });
  return { view, blur: () => act(async () => { (blur as unknown as () => void)?.(); }) };
}
const openCart = (view: any) => act(async () => view.root.findAll((n: any) => n.props && n.props.trailing && n.props.trailing.props?.className === 'cart-counter')[0].props.trailing.props.onClick());
const dialogs = (view: any) => view.root.findAll((n: any) => n.type === 'dialog').length;

it('registers a focus effect whose blur cleanup exists', async () => {
  const { view } = await mountFocused();
  expect(typeof h.focus).toBe('function');
  await act(async () => view.unmount());
});
it('leaving the Services screen closes an open cart panel and keeps the cart', async () => {
  const { view, blur } = await mountFocused();
  await openCart(view);
  expect(dialogs(view)).toBe(1);
  expect(view.root.findAll((n: any) => n.type === 'cart-review')).toHaveLength(1);
  await blur();
  expect(dialogs(view)).toBe(0);
  expect(cart.ids).toEqual([rows[0].id]);
  expect(cart.remove).not.toHaveBeenCalled(); expect(cart.clear).not.toHaveBeenCalled(); expect(cart.toggle).not.toHaveBeenCalled();
  await act(async () => view.unmount());
});
it('while the screen stays focused the cart panel stays open', async () => {
  const { view } = await mountFocused();
  await openCart(view);
  await act(async () => {});
  expect(dialogs(view)).toBe(1);
  await act(async () => view.unmount());
});
it('coming back after leaving opens the cart again normally', async () => {
  const { view, blur } = await mountFocused();
  await openCart(view); await blur();
  await act(async () => { h.focus?.(); });
  await openCart(view);
  expect(dialogs(view)).toBe(1);
  await act(async () => view.unmount());
});
