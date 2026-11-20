import { render, screen } from '@testing-library/react';
import { VerifiedCouncilMedicalCode } from './verifiedCouncilMedicalCode';

describe('VerifiedCouncilMedicalCode', () => {
  it('shows the label, the code and a «تأیید‌شده» mark, as plain text (no link)', () => {
    const { container } = render(<VerifiedCouncilMedicalCode code="142069" />);
    expect(screen.getByTestId('verified-council-medical-code')).toBeInTheDocument();
    expect(screen.getByText('کدنظام پزشکی')).toBeInTheDocument();
    expect(screen.getByText('142069')).toBeInTheDocument();
    expect(screen.getByText(/تأیید/)).toBeInTheDocument();
    expect(container.querySelector('a')).toBeNull();
  });

  it('uses the label override for psychologists', () => {
    render(<VerifiedCouncilMedicalCode code="55" label="شماره عضویت" />);
    expect(screen.getByText('شماره عضویت')).toBeInTheDocument();
  });

  it('renders nothing without a code', () => {
    const { container } = render(<VerifiedCouncilMedicalCode code="  " />);
    expect(container).toBeEmptyDOMElement();
  });
});
