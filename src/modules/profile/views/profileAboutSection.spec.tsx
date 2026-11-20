import { render, screen } from '@testing-library/react';
import ProfileAboutSection from './profileAboutSection';

jest.mock('@/modules/profile/views/biography', () => ({ __esModule: true, default: () => <div data-testid="bio" /> }));

describe('ProfileAboutSection: the council number is always shown; only the badge is conditional', () => {
  it("no badge: exactly today's code line, no mark", () => {
    render(<ProfileAboutSection biography="<p>x</p>" medicalCode="142069" />);
    expect(screen.getByTestId('locked-council-medical-code')).toHaveTextContent('کدنظام پزشکی: 142069');
    expect(screen.queryByTestId('credential-badge')).toBeNull();
    expect(screen.queryByText(/تأییدشده/)).toBeNull();
  });

  it('verified: the same code line stays AND a plain-text badge (no link) joins it on the same row', () => {
    const { container } = render(<ProfileAboutSection biography="<p>x</p>" medicalCode="142069" credentialVerified />);
    const code = screen.getByTestId('locked-council-medical-code');
    expect(code).toHaveTextContent('کدنظام پزشکی: 142069');
    const badge = screen.getByTestId('credential-badge');
    expect(badge).toHaveTextContent('تأییدشده');
    expect(code.parentElement).toBe(badge.parentElement);
    expect(container.querySelector('a')).toBeNull();
    expect(screen.getByTestId('bio')).toBeInTheDocument();
  });

  it('psychologist label is kept next to the badge', () => {
    render(<ProfileAboutSection biography="" medicalCode="55" medicalCodeLabel="شماره عضویت" credentialVerified />);
    expect(screen.getByTestId('locked-council-medical-code')).toHaveTextContent('شماره عضویت: 55');
    expect(screen.getByTestId('credential-badge')).toBeInTheDocument();
  });

  it('verified but no code: nothing for the code, no orphan badge', () => {
    render(<ProfileAboutSection biography="<p>x</p>" medicalCode="" credentialVerified />);
    expect(screen.queryByTestId('credential-badge')).toBeNull();
  });
});
