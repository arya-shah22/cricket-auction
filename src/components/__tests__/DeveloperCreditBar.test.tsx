// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEVELOPER_CREDIT_NAME,
  DEVELOPER_CREDIT_NAME_GU,
  DeveloperCreditBar,
} from '../DeveloperCreditBar';

afterEach(() => {
  cleanup();
});

describe('DeveloperCreditBar', () => {
  it('renders both English and Gujarati developer names prominently', () => {
    render(<DeveloperCreditBar />);

    const region = screen.getByRole('region', { name: 'Developer credit' });
    expect(region).toBeTruthy();
    expect(screen.getAllByText(DEVELOPER_CREDIT_NAME).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(DEVELOPER_CREDIT_NAME_GU).length).toBeGreaterThanOrEqual(1);
    expect(region.textContent).toContain('Developed by');
    expect(region.textContent).toContain('Arya Ajay Shah (Moriya)');
    expect(region.textContent).toContain('આર્ય અજય શાહ (મોરિયા)');
  });

  it('toggles pause state cleanly via the accessible control button', () => {
    const { container } = render(<DeveloperCreditBar />);

    const pauseBtn = screen.getByRole('button', { name: 'Pause developer credit scroll' });
    expect(pauseBtn.hasAttribute('aria-pressed')).toBe(false);
    expect(container.querySelector('.dev-ticker-viewport')?.classList.contains('is-paused')).toBe(
      false
    );

    fireEvent.click(pauseBtn);
    expect(container.querySelector('.dev-ticker-viewport')?.classList.contains('is-paused')).toBe(
      true
    );

    const resumeBtn = screen.getByRole('button', { name: 'Resume developer credit scroll' });
    fireEvent.click(resumeBtn);
    expect(container.querySelector('.dev-ticker-viewport')?.classList.contains('is-paused')).toBe(
      false
    );
  });
});
