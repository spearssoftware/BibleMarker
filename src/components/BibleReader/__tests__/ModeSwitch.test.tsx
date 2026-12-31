/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { useState } from 'react';
import { ModeSwitch } from '../ModeSwitch';
import { useAppModeStore } from '@/stores/appModeStore';
import { usePanelStore } from '@/stores/panelStore';
import { usePlanPageStore } from '@/stores/planPageStore';

vi.mock('@/lib/discovery-config', () => ({
  useDiscoveryEnabled: () => true,
  getDiscoveryEnabled: () => true,
}));
vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));

function Harness() {
  const [open, setOpen] = useState(false);
  return <ModeSwitch menuOpen={open} onMenuOpenChange={setOpen} />;
}

beforeEach(() => {
  useAppModeStore.setState({ mode: 'read' });
  usePanelStore.setState({ activePanel: null, returnPanel: null, isCollapsed: false, isPinned: false, orientation: 'horizontal' });
});

afterEach(cleanup);

describe('ModeSwitch wide', () => {
  it('renders a radiogroup with the current mode checked', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Read', 'Plan', 'Study']);
    expect(screen.getByRole('radio', { name: 'Read' }).getAttribute('aria-checked')).toBe('true');
  });

  it('switches mode when another option is clicked', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('radio', { name: 'Study' }));
    expect(useAppModeStore.getState().mode).toBe('study');
    expect(screen.getByRole('radio', { name: 'Study' }).getAttribute('aria-checked')).toBe('true');
  });

  it('wraps the control in the mode-switch tour target', () => {
    const { container } = render(<Harness />);
    const target = container.querySelector('[data-mode-switch]');
    expect(target).not.toBeNull();
    expect(within(target as HTMLElement).getByRole('radiogroup', { name: 'Mode' })).toBeTruthy();
  });
});

describe('ModeSwitch narrow', () => {
  beforeEach(() => {
    usePanelStore.setState({ orientation: 'vertical' });
  });

  it('renders a button labelled with the current mode', () => {
    useAppModeStore.setState({ mode: 'study' });
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Mode: Study' });
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('puts the mode-switch tour target on the chip button', () => {
    const { container } = render(<Harness />);
    const targets = container.querySelectorAll('[data-mode-switch]');
    expect(targets).toHaveLength(1);
    expect(targets[0]).toBe(screen.getByRole('button', { name: 'Mode: Read' }));
  });

  it('opens a menu of options with one-liners and switches on choice', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Mode: Read' }));
    const menu = screen.getByRole('menu', { name: 'Mode' });
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items).toHaveLength(3);
    expect(items[0].getAttribute('aria-checked')).toBe('true');
    expect(items[2].textContent).toContain('The full inductive toolset');
    fireEvent.click(items[2]);
    expect(useAppModeStore.getState().mode).toBe('study');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('ModeSwitch while reading from a plan', () => {
  it.each(['horizontal', 'vertical'] as const)('returns to the plan page when Plan is chosen again (%s)', (orientation) => {
    usePanelStore.setState({ orientation, activePanel: 'discovery' });
    useAppModeStore.setState({ mode: 'plan' });
    usePlanPageStore.setState({ open: false });
    render(<Harness />);
    if (orientation === 'vertical') fireEvent.click(screen.getByRole('button', { name: 'Mode: Plan' }));
    fireEvent.click(screen.getByRole(orientation === 'vertical' ? 'menuitemradio' : 'radio', { name: /^Plan/ }));
    expect(usePlanPageStore.getState().open).toBe(true);
    expect(usePanelStore.getState().activePanel).toBeNull();
  });
});
