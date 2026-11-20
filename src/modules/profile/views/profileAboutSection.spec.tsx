import { render, screen } from '@testing-library/react';
import ProfileAboutSection from './profileAboutSection';

jest.mock('@/modules/profile/views/biography', () => ({ __esModule: true, default: () => <div data-testid="bio" /> }));

describe('ProfileAboutSection code row', () => {
  it("flag off / not verified: the old plain line, no mark (today's behaviour)", () => {
    render(<ProfileAboutSection biography="<p>x</p>" medicalCode="142069" />);
    expect(screen.getByTestId('locked-council-medical-code')).toHaveTextContent('کدنظام پزشکی: 142069');
    expect(screen.queryByTestId('verified-council-medical-code')).toBeNull();
    expect(screen.queryByText(/تأییدشده/)).toBeNull();
  });

  it('verified: the separate row with the mark replaces the plain line', () => {
    render(<ProfileAboutSection biography="<p>x</p>" medicalCode="142069" credentialVerified />);
    expect(screen.getByTestId('verified-council-medical-code')).toBeInTheDocument();
    expect(screen.queryByTestId('locked-council-medical-code')).toBeNull();
    expect(screen.getByTestId('bio')).toBeInTheDocument();
  });

  it('verified but no code: nothing is shown for the code', () => {
    render(<ProfileAboutSection biography="<p>x</p>" medicalCode="" credentialVerified />);
    expect(screen.queryByTestId('verified-council-medical-code')).toBeNull();
  });
});
