import React from 'react';
import { act, create } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';
import { control, words } from '../../../test/stubs/find';
const h = vi.hoisted(() => ({ push: vi.fn(), params: {} as { serviceId?: string } }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: h.push, replace: h.push }), useLocalSearchParams: () => h.params, Redirect: ({ href }: any) => React.createElement('Redirect', { href }) }));
vi.mock('../../ui/Dock', () => import('../../../test/stubs/dock'));
vi.mock('../../ui/kit', () => ({ Button: 'Button', Field: 'Field', T: 'T', Notice: ({ action, ...p }: any) => React.createElement('Notice', p, action), Screen: ({ header, children, dock }: any) => React.createElement('Screen', null, header, children, dock) }));
import Repairs from './repairs';
import Checkup from './checkup';

it('the old repairs address opens the Repair part of Services', async () => {
  let r: any; await act(async () => { r = create(<Repairs />); });
  expect(r.root.findByType('Redirect').props.href).toMatchObject({ pathname: '/(tabs)/catalogue', params: { home: 'garage' } });
  await act(async () => r.unmount());
});

it('sends what the customer picked and wrote to the booking screen', async () => {
  h.params = { serviceId: 'svc-check' };
  let r: any; await act(async () => { r = create(<Checkup />); });
  await act(async () => control(r, 'Brakes')!.props.onPress());
  expect(r.root.findAll((n: any) => n.props.accessibilityLabel === 'Brakes' && n.props.accessibilityState)[0].props.accessibilityState).toMatchObject({ checked: true });
  await act(async () => r.root.findByType('Field').props.onChangeText('Squeak'));
  await act(async () => control(r, 'Choose car and day')!.props.onPress());
  expect(h.push).toHaveBeenCalledWith({ pathname: '/(tabs)/book/[serviceId]', params: { serviceId: 'svc-check', notes: 'Check-up: Brakes. Squeak' } });
  await act(async () => r.unmount());
});

it('without a check picked it sends the customer to Repair instead of a dead form', async () => {
  h.params = {};
  let r: any; await act(async () => { r = create(<Checkup />); });
  expect(words(r.toJSON())).toContain('Start from Repair');
  expect(control(r, 'Choose car and day')).toBeUndefined();
  await act(async () => r.unmount());
});
